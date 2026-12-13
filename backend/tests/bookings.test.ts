import {
    afterAll,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it
} from "vitest";

import request from "supertest";

import { createApp } from "../src/app.js";
import { signToken } from "../src/modules/auth/token.js";
import { testPool } from "./helpers/database.js";

const secret = "a".repeat(64);
const app = createApp(testPool, secret);

let userId: number;
let otherUserId: number;
let adminId: number;

let userToken: string;
let otherToken: string;
let adminToken: string;

let eventId: number;

async function cleanupEvents() {
    await testPool.query(`
        DELETE FROM bookings
        WHERE event_id IN (
            SELECT id FROM events
            WHERE event_code LIKE 'BOOKTEST-%'
        )
    `);

    await testPool.query(`
        DELETE FROM events
        WHERE event_code LIKE 'BOOKTEST-%'
    `);
}

beforeAll(async () => {
    const result = await testPool.query(`
        INSERT INTO users (
            name, email, password_hash, role
        )
        VALUES
            ('Booking User', 'booking-user@example.com', 'hash', 'user'),
            ('Other User', 'booking-other@example.com', 'hash', 'user'),
            ('Booking Admin', 'booking-admin@example.com', 'hash', 'admin')
        RETURNING id, email
    `);

    userId = result.rows.find(
        row => row.email === "booking-user@example.com"
    ).id;

    otherUserId = result.rows.find(
        row => row.email === "booking-other@example.com"
    ).id;

    adminId = result.rows.find(
        row => row.email === "booking-admin@example.com"
    ).id;

    userToken = signToken(userId, secret);
    otherToken = signToken(otherUserId, secret);
    adminToken = signToken(adminId, secret);
});

beforeEach(async () => {
    await cleanupEvents();

    const result = await testPool.query(`
        INSERT INTO events (
            event_code,
            name,
            venue,
            category,
            starts_at,
            ticket_price_minor,
            total_seats,
            seats_available
        )
        VALUES (
            'BOOKTEST-EVT001',
            'Booking Test Concert',
            'Mumbai',
            'concert',
            NOW() + INTERVAL '10 days',
            50000,
            5,
            5
        )
        RETURNING id
    `);

    eventId = result.rows[0].id;
});

afterAll(async () => {
    try {
        await cleanupEvents();

        await testPool.query(`
            DELETE FROM users
            WHERE email IN (
                'booking-user@example.com',
                'booking-other@example.com',
                'booking-admin@example.com'
            )
        `);
    } finally {
        await testPool.end();
    }
});

function book(
    tickets: unknown = 2,
    token = userToken
) {
    return request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", `Bearer ${token}`)
        .send({ tickets });
}

function cancel(
    bookingId: number,
    token = userToken
) {
    return request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${token}`);
}

async function confirmedBooking(
    tickets = 2,
    token = userToken
) {
    const response = await book(tickets, token);

    expect(response.status).toBe(201);

    return response.body.data;
}

async function inventory() {
    const result = await testPool.query(
        `SELECT total_seats, seats_available
         FROM events WHERE id = $1`,
        [eventId]
    );

    return result.rows[0];
}

async function bookingCount() {
    const result = await testPool.query(
        `SELECT COUNT(*)::int AS count
         FROM bookings WHERE event_id = $1`,
        [eventId]
    );

    return result.rows[0].count;
}

describe("Ticket booking", () => {
    it("books tickets and deducts inventory", async () => {
        const response = await book(3);

        expect(response.status).toBe(201);

        expect(response.body.data).toMatchObject({
            userId,
            eventId,
            tickets: 3,
            unitPriceMinor: 50000,
            totalPriceMinor: "150000",
            status: "confirmed",
            cancelledAt: null
        });

        expect(await inventory()).toEqual({
            total_seats: 5,
            seats_available: 2
        });

        expect(await bookingCount()).toBe(1);
    });

    it("requires authentication", async () => {
        const response = await request(app)
            .post(`/api/events/${eventId}/book`)
            .send({ tickets: 1 });

        expect(response.status).toBe(401);
        expect(await bookingCount()).toBe(0);
    });

    it.each([0, -1, 1.5, "2", null, 2147483648])(
        "rejects invalid ticket quantity %j",
        async tickets => {
            const response = await book(tickets);

            expect(response.status).toBe(400);
            expect(await bookingCount()).toBe(0);

            expect((await inventory()).seats_available)
                .toBe(5);
        }
    );

    it("rejects insufficient availability", async () => {
        const response = await book(6);

        expect(response.status).toBe(409);
        expect(await bookingCount()).toBe(0);

        expect((await inventory()).seats_available)
            .toBe(5);
    });

    it("allows booking exactly the available seats", async () => {
        await confirmedBooking(5);

        expect((await inventory()).seats_available)
            .toBe(0);
    });

    it("rejects booking a started event", async () => {
        await testPool.query(
            `UPDATE events
             SET starts_at = NOW() - INTERVAL '1 day'
             WHERE id = $1`,
            [eventId]
        );

        expect((await book()).status).toBe(409);
        expect(await bookingCount()).toBe(0);
    });

    it("rejects booking a deleted event", async () => {
        await testPool.query(
            `UPDATE events SET deleted_at = NOW()
             WHERE id = $1`,
            [eventId]
        );

        expect((await book()).status).toBe(404);
        expect(await bookingCount()).toBe(0);
    });

    it("rejects client-controlled identity and pricing", async () => {
        const response = await request(app)
            .post(`/api/events/${eventId}/book`)
            .set("Authorization", `Bearer ${userToken}`)
            .send({
                tickets: 1,
                userId: otherUserId,
                unitPriceMinor: 1
            });

        expect(response.status).toBe(400);
        expect(await bookingCount()).toBe(0);
    });

    it("preserves exact totals beyond JavaScript safe integer range", async () => {
        await testPool.query(
            `UPDATE events
             SET ticket_price_minor = 2147483647,
                 total_seats = 2147483647,
                 seats_available = 2147483647
             WHERE id = $1`,
            [eventId]
        );

        const response = await book(2147483647);

        expect(response.status).toBe(201);

        expect(response.body.data.totalPriceMinor)
            .toBe("4611686014132420609");

        expect((await inventory()).seats_available)
            .toBe(0);
    });

    it("does not oversell during simultaneous requests", async () => {
        const responses = await Promise.all([
            book(4, userToken),
            book(3, otherToken)
        ]);

        expect(
            responses.map(r => r.status).sort()
        ).toEqual([201, 409]);

        const successful = responses.find(
            response => response.status === 201
        )!;

        expect(await bookingCount()).toBe(1);

        expect((await inventory()).seats_available)
            .toBe(5 - successful.body.data.tickets);
    });
});

describe("Booking history", () => {
    it("requires authentication", async () => {
        const response = await request(app)
            .get("/api/bookings/me");

        expect(response.status).toBe(401);
    });

    it("returns only the authenticated user's bookings", async () => {
        const own = await confirmedBooking(2);
        await confirmedBooking(1, otherToken);

        const response = await request(app)
            .get("/api/bookings/me")
            .set("Authorization", `Bearer ${userToken}`);

        expect(response.status).toBe(200);

        expect(
            response.body.data.map((booking: any) => booking.id)
        ).toEqual([own.id]);

        expect(response.body.data[0].event.name)
            .toBe("Booking Test Concert");
    });

    it("preserves historical prices after event price changes", async () => {
        const booking = await confirmedBooking(2);

        await testPool.query(
            `UPDATE events SET ticket_price_minor = 80000
             WHERE id = $1`,
            [eventId]
        );

        const response = await request(app)
            .get("/api/bookings/me")
            .set("Authorization", `Bearer ${userToken}`);

        expect(response.status).toBe(200);

        expect(response.body.data[0]).toMatchObject({
            id: booking.id,
            unitPriceMinor: 50000,
            totalPriceMinor: "100000"
        });
    });

    it("retains historical bookings for deleted events", async () => {
        const booking = await confirmedBooking();

        await cancel(booking.id);

        await request(app)
            .delete(`/api/events/${eventId}`)
            .set("Authorization", `Bearer ${adminToken}`)
            .expect(204);

        const response = await request(app)
            .get("/api/bookings/me")
            .set("Authorization", `Bearer ${userToken}`);

        expect(response.status).toBe(200);

        expect(response.body.data[0]).toMatchObject({
            id: booking.id,
            status: "cancelled"
        });
    });
});

describe("Booking cancellation", () => {
    it("cancels a booking and restores inventory", async () => {
        const booking = await confirmedBooking(3);

        const response = await cancel(booking.id);

        expect(response.status).toBe(200);
        expect(response.body.data.status).toBe("cancelled");

        expect(response.body.data.cancelledAt)
            .not.toBeNull();

        expect((await inventory()).seats_available)
            .toBe(5);
    });

    it("prevents double cancellation", async () => {
        const booking = await confirmedBooking();

        expect((await cancel(booking.id)).status)
            .toBe(200);

        expect((await cancel(booking.id)).status)
            .toBe(409);

        expect((await inventory()).seats_available)
            .toBe(5);
    });

    it("prevents another user from cancelling", async () => {
        const booking = await confirmedBooking();

        expect(
            (await cancel(booking.id, otherToken)).status
        ).toBe(404);

        expect((await inventory()).seats_available)
            .toBe(3);
    });

    it("does not allow administrators to bypass ownership", async () => {
        const booking = await confirmedBooking();

        expect(
            (await cancel(booking.id, adminToken)).status
        ).toBe(404);

        expect((await inventory()).seats_available)
            .toBe(3);
    });

    it("rejects cancellation after the event starts", async () => {
        const booking = await confirmedBooking();

        await testPool.query(
            `UPDATE events
             SET starts_at = NOW() - INTERVAL '1 day'
             WHERE id = $1`,
            [eventId]
        );

        expect((await cancel(booking.id)).status)
            .toBe(409);

        expect((await inventory()).seats_available)
            .toBe(3);
    });

    it("restores inventory only once during concurrent cancellation", async () => {
        const booking = await confirmedBooking();

        const responses = await Promise.all([
            cancel(booking.id),
            cancel(booking.id)
        ]);

        expect(
            responses.map(response => response.status).sort()
        ).toEqual([200, 409]);

        expect((await inventory()).seats_available)
            .toBe(5);
    });
});
