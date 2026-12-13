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

let adminId: number;
let userId: number;
let adminToken: string;
let userToken: string;

const future = new Date(
    Date.now() + 86400000 * 10
).toISOString();

const past = new Date(
    Date.now() - 86400000
).toISOString();

const eventInput = {
    eventCode: "API-EVT001",
    name: "Tech Summit",
    venue: "Mumbai",
    category: "conference",
    startsAt: future,
    ticketPriceMinor: 50000,
    totalSeats: 100
};

async function cleanupEvents() {
    await testPool.query(
        `DELETE FROM bookings
         WHERE event_id IN (
            SELECT id FROM events
            WHERE event_code LIKE 'API-%'
         )`
    );

    await testPool.query(
        "DELETE FROM events WHERE event_code LIKE 'API-%'"
    );
}

beforeAll(async () => {
    const result = await testPool.query(
        `INSERT INTO users
            (name, email, password_hash, role)
         VALUES
            ('Event Admin', 'event-api-admin@example.com', 'hash', 'admin'),
            ('Event User', 'event-api-user@example.com', 'hash', 'user')
         RETURNING id, role`
    );

    adminId = result.rows.find(
        row => row.role === "admin"
    ).id;

    userId = result.rows.find(
        row => row.role === "user"
    ).id;

    adminToken = signToken(adminId, secret);
    userToken = signToken(userId, secret);
});

beforeEach(cleanupEvents);

afterAll(async () => {
    try {
        await cleanupEvents();

        await testPool.query(
            "DELETE FROM users WHERE id IN ($1, $2)",
            [adminId, userId]
        );
    } finally {
        await testPool.end();
    }
});

async function createEvent(
    overrides: Record<string, unknown> = {}
) {
    return request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ ...eventInput, ...overrides });
}

async function existingEvent(
    overrides: Record<string, unknown> = {}
) {
    const response = await createEvent(overrides);

    expect(response.status).toBe(201);

    return response.body.data;
}

async function storedEvent(id: number) {
    const result = await testPool.query(
        "SELECT * FROM events WHERE id = $1",
        [id]
    );

    return result.rows[0];
}

async function insertBooking(eventId: number) {
    const client = await testPool.connect();

    try {
        await client.query("BEGIN");

        await client.query(
            `UPDATE events
             SET seats_available = seats_available - 2
             WHERE id = $1`,
            [eventId]
        );

        await client.query(
            `INSERT INTO bookings (
                user_id, event_id, tickets,
                unit_price_minor, total_price_minor
             )
             VALUES ($1, $2, 2, 50000, 100000)`,
            [userId, eventId]
        );

        await client.query("COMMIT");
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

describe("Event creation", () => {
    it("allows administrators to create events", async () => {
        const response = await createEvent();

        expect(response.status).toBe(201);

        expect(response.body.data).toMatchObject({
            eventCode: "API-EVT001",
            totalSeats: 100,
            seatsAvailable: 100,
            ticketPriceMinor: 50000
        });

        const stored = await storedEvent(
            response.body.data.id
        );

        expect(stored.seats_available).toBe(100);
    });

    it("rejects anonymous creation", async () => {
        const response = await request(app)
            .post("/api/events")
            .send(eventInput);

        expect(response.status).toBe(401);
    });

    it("rejects regular-user creation", async () => {
        const response = await request(app)
            .post("/api/events")
            .set("Authorization", `Bearer ${userToken}`)
            .send(eventInput);

        expect(response.status).toBe(403);

        const result = await testPool.query(
            "SELECT id FROM events WHERE event_code = $1",
            [eventInput.eventCode]
        );

        expect(result.rowCount).toBe(0);
    });

    it("normalizes event codes", async () => {
        const response = await createEvent({
            eventCode: " api-evt001 "
        });

        expect(response.status).toBe(201);
        expect(response.body.data.eventCode).toBe("API-EVT001");
    });

    it("rejects duplicate normalized event codes", async () => {
        await existingEvent();

        const response = await createEvent({
            eventCode: "api-evt001"
        });

        expect(response.status).toBe(409);
    });

    it.each([
        { ticketPriceMinor: -1 },
        { ticketPriceMinor: 1.5 },
        { totalSeats: -1 },
        { totalSeats: "100" },
        { startsAt: past },
        { startsAt: "invalid-date" },
        { name: "" },
        { seatsAvailable: 999 }
    ])("rejects invalid event input %j", async invalid => {
        const response = await createEvent(invalid);

        expect(response.status).toBe(400);
    });

    it("allows free events with zero capacity", async () => {
        const response = await createEvent({
            ticketPriceMinor: 0,
            totalSeats: 0
        });

        expect(response.status).toBe(201);
        expect(response.body.data.seatsAvailable).toBe(0);
    });
});

describe("Event listing and search", () => {
    it("requires authentication", async () => {
        expect(
            (await request(app).get("/api/events")).status
        ).toBe(401);

        expect(
            (await request(app).get("/api/events/search")).status
        ).toBe(401);
    });

    it("excludes deleted and past events", async () => {
        const active = await existingEvent();

        const archived = await existingEvent({
            eventCode: "API-DELETED"
        });

        const started = await existingEvent({
            eventCode: "API-STARTED"
        });

        await testPool.query(
            "UPDATE events SET deleted_at = NOW() WHERE id = $1",
            [archived.id]
        );

        await testPool.query(
            "UPDATE events SET starts_at = $1 WHERE id = $2",
            [past, started.id]
        );

        const response = await request(app)
            .get("/api/events")
            .set("Authorization", `Bearer ${userToken}`);

        expect(response.status).toBe(200);

        const testEvents = response.body.data.filter(
            (event: any) => event.eventCode.startsWith("API-")
        );

        expect(testEvents.map((event: any) => event.id))
            .toEqual([active.id]);
    });

    it("includes sold-out upcoming events", async () => {
        const event = await existingEvent({
            totalSeats: 0
        });

        const response = await request(app)
            .get("/api/events")
            .set("Authorization", `Bearer ${userToken}`);

        expect(response.body.data).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: event.id,
                    seatsAvailable: 0
                })
            ])
        );
    });

    it("combines search filters", async () => {
        const matching = await existingEvent({
            name: "Unique Tech Summit"
        });

        await existingEvent({
            eventCode: "API-DELHI",
            name: "Unique Tech Workshop",
            venue: "Delhi"
        });

        const response = await request(app)
            .get("/api/events/search")
            .query({
                name: "unique tech",
                venue: "Mumbai",
                category: "CONFERENCE",
                minPriceMinor: "50000",
                maxPriceMinor: "50000"
            })
            .set("Authorization", `Bearer ${userToken}`);

        expect(response.status).toBe(200);

        expect(response.body.data.map((event: any) => event.id))
            .toEqual([matching.id]);
    });

    it("treats SQL wildcard characters literally", async () => {
        const matching = await existingEvent({
            name: "API Stage_1"
        });

        await existingEvent({
            eventCode: "API-WILDCARD",
            name: "API StageA1"
        });

        const response = await request(app)
            .get("/api/events/search")
            .query({ name: "API Stage_1" })
            .set("Authorization", `Bearer ${userToken}`);

        expect(response.status).toBe(200);

        expect(response.body.data.map((event: any) => event.id))
            .toEqual([matching.id]);
    });

    it.each([
        { minPriceMinor: "-1" },
        { minPriceMinor: "" },
        { maxPriceMinor: "1.5" },
        { minPriceMinor: "100", maxPriceMinor: "10" },
        { dateFrom: "invalid" },
        { unknown: "value" }
    ])("rejects invalid filters %j", async filters => {
        const response = await request(app)
            .get("/api/events/search")
            .query(filters)
            .set("Authorization", `Bearer ${userToken}`);

        expect(response.status).toBe(400);
    });
});

describe("Event metadata updates", () => {
    const { totalSeats: _, ...metadata } = eventInput;

    it("updates metadata without changing inventory", async () => {
        const event = await existingEvent();

        await insertBooking(event.id);

        const response = await request(app)
            .put(`/api/events/${event.id}`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                ...metadata,
                name: "Updated Summit",
                ticketPriceMinor: 80000
            });

        expect(response.status).toBe(200);

        expect(response.body.data).toMatchObject({
            name: "Updated Summit",
            ticketPriceMinor: 80000,
            totalSeats: 100,
            seatsAvailable: 98
        });

        const result = await testPool.query(
            "SELECT total_price_minor FROM bookings WHERE event_id = $1",
            [event.id]
        );

        expect(result.rows[0].total_price_minor)
            .toBe("100000");
    });

    it("rejects direct inventory modification", async () => {
        const event = await existingEvent();

        const response = await request(app)
            .put(`/api/events/${event.id}`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                ...metadata,
                seatsAvailable: 999
            });

        expect(response.status).toBe(400);

        expect((await storedEvent(event.id)).seats_available)
            .toBe(100);
    });

    it("rejects rescheduling into the past", async () => {
        const event = await existingEvent();

        const response = await request(app)
            .put(`/api/events/${event.id}`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ ...metadata, startsAt: past });

        expect(response.status).toBe(409);
    });

    it("rejects regular-user updates", async () => {
        const event = await existingEvent();

        const response = await request(app)
            .put(`/api/events/${event.id}`)
            .set("Authorization", `Bearer ${userToken}`)
            .send(metadata);

        expect(response.status).toBe(403);
    });
});

describe("Event deletion", () => {
    it("soft-deletes events", async () => {
        const event = await existingEvent();

        const response = await request(app)
            .delete(`/api/events/${event.id}`)
            .set("Authorization", `Bearer ${adminToken}`);

        expect(response.status).toBe(204);

        expect((await storedEvent(event.id)).deleted_at)
            .not.toBeNull();
    });

    it("rejects deletion with confirmed future bookings", async () => {
        const event = await existingEvent();

        await insertBooking(event.id);

        const response = await request(app)
            .delete(`/api/events/${event.id}`)
            .set("Authorization", `Bearer ${adminToken}`);

        expect(response.status).toBe(409);

        expect((await storedEvent(event.id)).deleted_at)
            .toBeNull();
    });

    it("rejects regular-user deletion", async () => {
        const event = await existingEvent();

        const response = await request(app)
            .delete(`/api/events/${event.id}`)
            .set("Authorization", `Bearer ${userToken}`);

        expect(response.status).toBe(403);
    });
});

describe("Seat additions", () => {
    it("increases capacity and availability together", async () => {
        const event = await existingEvent();

        await insertBooking(event.id);

        const response = await request(app)
            .post(`/api/events/${event.id}/add-seats`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ seats: 50 });

        expect(response.status).toBe(200);

        expect(response.body.data).toMatchObject({
            totalSeats: 150,
            seatsAvailable: 148
        });
    });

    it.each([0, -1, 1.5, "10"])(
        "rejects invalid seat quantity %j",
        async seats => {
            const event = await existingEvent();

            const response = await request(app)
                .post(`/api/events/${event.id}/add-seats`)
                .set("Authorization", `Bearer ${adminToken}`)
                .send({ seats });

            expect(response.status).toBe(400);

            expect((await storedEvent(event.id)).total_seats)
                .toBe(100);
        }
    );

    it("rejects capacity overflow without mutation", async () => {
        const event = await existingEvent({
            totalSeats: 2147483647
        });

        const response = await request(app)
            .post(`/api/events/${event.id}/add-seats`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ seats: 1 });

        expect(response.status).toBe(409);

        expect((await storedEvent(event.id)).total_seats)
            .toBe(2147483647);
    });

    it("preserves concurrent seat increments", async () => {
        const event = await existingEvent();

        const responses = await Promise.all(
            [30, 50].map(seats =>
                request(app)
                    .post(`/api/events/${event.id}/add-seats`)
                    .set("Authorization", `Bearer ${adminToken}`)
                    .send({ seats })
            )
        );

        expect(responses.map(response => response.status))
            .toEqual([200, 200]);

        const stored = await storedEvent(event.id);

        expect(stored.total_seats).toBe(180);
        expect(stored.seats_available).toBe(180);
    });

    it("rejects regular-user seat additions", async () => {
        const event = await existingEvent();

        const response = await request(app)
            .post(`/api/events/${event.id}/add-seats`)
            .set("Authorization", `Bearer ${userToken}`)
            .send({ seats: 50 });

        expect(response.status).toBe(403);
    });
});
