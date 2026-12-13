
import {
    afterAll,
    beforeEach,
    afterEach,
    describe,
    expect,
    it
} from "vitest";
import type { PoolClient } from "pg";
import { testPool } from "./helpers/database.js";

let client: PoolClient;

beforeEach(async () => {
    client = await testPool.connect();

    try {
        await client.query("BEGIN");
    } catch (error) {
        client.release(true);
        throw error;
    }
});

afterEach(async () => {
    try {
        await client.query("ROLLBACK");
    } finally {
        client.release();
    }
});

afterAll(async () => {
    await testPool.end();
});

async function createUser() {
    const result = await client.query(
        `INSERT INTO users (name, email, password_hash)
         VALUES ($1, $2, $3)
         RETURNING *`,
        ["Test User", "schema@example.com", "test-hash"]
    );

    return result.rows[0];
}

async function createEvent(
    code = "EVT001",
    price = 50000,
    totalSeats = 100,
    availableSeats = 100
) {
    const result = await client.query(
        `INSERT INTO events (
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
            $1, $2, $3, $4,
            NOW() + INTERVAL '1 day',
            $5, $6, $7
        )
        RETURNING *`,
        [
            code,
            "Music Festival",
            "Mumbai",
            "concert",
            price,
            totalSeats,
            availableSeats
        ]
    );

    return result.rows[0];
}

async function createBooking(
    tickets = 2,
    unitPrice = 50000,
    totalPrice = "100000"
) {
    const user = await createUser();
    const event = await createEvent();

    await client.query(
        `UPDATE events
         SET seats_available = seats_available - $1
         WHERE id = $2`,
        [tickets, event.id]
    );

    const result = await client.query(
        `INSERT INTO bookings (
            user_id,
            event_id,
            tickets,
            unit_price_minor,
            total_price_minor
        )
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *`,
        [
            user.id,
            event.id,
            tickets,
            unitPrice,
            totalPrice
        ]
    );

    return result.rows[0];
}

describe("User constraints", () => {
    it("rejects duplicate emails", async () => {
        await createUser();

        await expect(createUser()).rejects.toMatchObject({
            code: "23505",
            constraint: "users_email_unique"
        });
    });

    it("rejects an invalid role", async () => {
        await expect(
            client.query(
                `INSERT INTO users
                 (name, email, password_hash, role)
                 VALUES ($1, $2, $3, $4)`,
                ["User", "role@example.com", "hash", "owner"]
            )
        ).rejects.toMatchObject({
            code: "23514",
            constraint: "users_role_valid"
        });
    });

    it("rejects non-normalized emails", async () => {
        await expect(
            client.query(
                `INSERT INTO users
                 (name, email, password_hash)
                 VALUES ($1, $2, $3)`,
                ["User", "TEST@example.com", "hash"]
            )
        ).rejects.toMatchObject({
            code: "23514",
            constraint: "users_email_normalized"
        });
    });
});

describe("Event schema", () => {
    it("persists a valid event", async () => {
        const event = await createEvent();

        expect(event.id).toBeGreaterThan(0);
        expect(event.event_code).toBe("EVT001");
        expect(event.total_seats).toBe(100);
        expect(event.seats_available).toBe(100);
    });

    it("rejects duplicate event codes", async () => {
        await createEvent();

        await expect(createEvent()).rejects.toMatchObject({
            code: "23505",
            constraint: "events_event_code_unique"
        });
    });

    it("rejects duplicate event codes during updates", async () => {
        await createEvent("EVT001");
        const second = await createEvent("EVT002");

        await expect(
            client.query(
                "UPDATE events SET event_code = $1 WHERE id = $2",
                ["EVT001", second.id]
            )
        ).rejects.toMatchObject({
            code: "23505",
            constraint: "events_event_code_unique"
        });
    });

    it("rejects a negative ticket price", async () => {
        await expect(
            createEvent("EVT001", -100)
        ).rejects.toMatchObject({
            code: "23514",
            constraint: "events_price_non_negative"
        });
    });

    it("rejects negative seat availability", async () => {
        await expect(
            createEvent("EVT001", 50000, 100, -1)
        ).rejects.toMatchObject({
            code: "23514",
            constraint: "events_inventory_valid"
        });
    });

    it("rejects availability exceeding capacity", async () => {
        await expect(
            createEvent("EVT001", 50000, 100, 101)
        ).rejects.toMatchObject({
            code: "23514",
            constraint: "events_inventory_valid"
        });
    });

    it("rejects reuse of a deleted event code", async () => {
        const event = await createEvent();

        await client.query(
            "UPDATE events SET deleted_at = NOW() WHERE id = $1",
            [event.id]
        );

        await expect(createEvent()).rejects.toMatchObject({
            code: "23505",
            constraint: "events_event_code_unique"
        });
    });
});

describe("Booking schema", () => {
    it("persists a confirmed booking with historical pricing", async () => {
        const booking = await createBooking();

        expect(booking.status).toBe("confirmed");
        expect(booking.tickets).toBe(2);
        expect(booking.unit_price_minor).toBe(50000);
        expect(booking.total_price_minor).toBe("100000");
        expect(booking.cancelled_at).toBeNull();
    });

    it("rejects zero tickets", async () => {
        await expect(
            createBooking(0, 50000, "0")
        ).rejects.toMatchObject({
            code: "23514",
            constraint: "bookings_tickets_positive"
        });
    });

    it("rejects inconsistent booking totals", async () => {
        await expect(
            createBooking(2, 50000, "99999")
        ).rejects.toMatchObject({
            code: "23514",
            constraint: "bookings_total_consistent"
        });
    });

    it("supports totals beyond the INTEGER range", async () => {
        const user = await createUser();
        const event = await createEvent(
            "EXPENSIVE",
            1000000000
        );

        const result = await client.query(
            `INSERT INTO bookings (
                user_id, event_id, tickets,
                unit_price_minor, total_price_minor
            )
            VALUES ($1, $2, 3, 1000000000, 3000000000)
            RETURNING total_price_minor`,
            [user.id, event.id]
        );

        expect(
            result.rows[0].total_price_minor
        ).toBe("3000000000");
    });

    it("requires a cancellation timestamp for cancelled bookings", async () => {
        const booking = await createBooking();

        await expect(
            client.query(
                `UPDATE bookings SET status = 'cancelled'
                 WHERE id = $1`,
                [booking.id]
            )
        ).rejects.toMatchObject({
            code: "23514",
            constraint: "bookings_cancellation_consistent"
        });
    });

    it("prevents physical deletion of referenced events", async () => {
        const booking = await createBooking();

        await expect(
            client.query(
                "DELETE FROM events WHERE id = $1",
                [booking.event_id]
            )
        ).rejects.toMatchObject({
            code: "23503"
        });
    });

    it("preserves booking totals after event price changes", async () => {
        const booking = await createBooking();

        await client.query(
            `UPDATE events
             SET ticket_price_minor = 80000
             WHERE id = $1`,
            [booking.event_id]
        );

        const result = await client.query(
            "SELECT * FROM bookings WHERE id = $1",
            [booking.id]
        );

        expect(result.rows[0].unit_price_minor).toBe(50000);
        expect(result.rows[0].total_price_minor).toBe("100000");
    });
});
