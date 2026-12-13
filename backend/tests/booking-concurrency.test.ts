import {
    afterAll,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it
} from "vitest";

import { Pool, type PoolClient } from "pg";
import request from "supertest";

import { createApp } from "../src/app.js";
import { signToken } from "../src/modules/auth/token.js";
import { testPool } from "./helpers/database.js";

import {
    waitForBlockedRequests
} from "./helpers/lock-observer.js";

const secret = "a".repeat(64);
const applicationName = "eventra-concurrency-test";

const databaseUrl = process.env.TEST_DATABASE_URL;

if (
    !databaseUrl ||
    new URL(databaseUrl).pathname !== "/eventra_test"
) {
    throw new Error("Isolated test database required");
}

const appPool = new Pool({
    connectionString: databaseUrl,
    application_name: applicationName,
    max: 4,
    connectionTimeoutMillis: 3000,
    lock_timeout: 12000,
    statement_timeout: 15000
});

const app = createApp(appPool, secret);

let eventId: number;
let userToken: string;
let otherToken: string;
let adminToken: string;

async function cleanup() {
    await testPool.query(`
        DELETE FROM bookings
        WHERE event_id IN (
            SELECT id FROM events
            WHERE event_code LIKE 'CONCTEST-%'
        )
    `);

    await testPool.query(`
        DELETE FROM events
        WHERE event_code LIKE 'CONCTEST-%'
    `);
}

beforeAll(async () => {
    const result = await testPool.query(`
        INSERT INTO users (
            name, email, password_hash, role
        )
        VALUES
          ('Concurrent User', 'conc-user@example.com', 'hash', 'user'),
          ('Concurrent Other', 'conc-other@example.com', 'hash', 'user'),
          ('Concurrent Admin', 'conc-admin@example.com', 'hash', 'admin')
        RETURNING id, email
    `);

    userToken = signToken(
        result.rows.find(
            row => row.email === "conc-user@example.com"
        ).id,
        secret
    );

    otherToken = signToken(
        result.rows.find(
            row => row.email === "conc-other@example.com"
        ).id,
        secret
    );

    adminToken = signToken(
        result.rows.find(
            row => row.email === "conc-admin@example.com"
        ).id,
        secret
    );
});

beforeEach(async () => {
    await cleanup();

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
            'CONCTEST-001',
            'Concurrency Test Event',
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
        await appPool.end();

        await cleanup();

        await testPool.query(`
            DELETE FROM users
            WHERE email IN (
                'conc-user@example.com',
                'conc-other@example.com',
                'conc-admin@example.com'
            )
        `);
    } finally {
        await testPool.end();
    }
});

function book(
    tickets: number,
    token = userToken
) {
    return request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", `Bearer ${token}`)
        .send({ tickets })
        .timeout({ deadline: 20000 })
        .ok(() => true);
}

function cancel(bookingId: number) {
    return request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${userToken}`)
        .timeout({ deadline: 20000 })
        .ok(() => true);
}

function removeEvent() {
    return request(app)
        .delete(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .timeout({ deadline: 20000 })
        .ok(() => true);
}

function addSeats(seats: number) {
    return request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ seats })
        .timeout({ deadline: 20000 })
        .ok(() => true);
}

async function state() {
    const result = await testPool.query(
        `SELECT
            e.total_seats,
            e.seats_available,
            e.deleted_at,
            COALESCE(
                SUM(b.tickets) FILTER (
                    WHERE b.status = 'confirmed'
                ),
                0
            )::int AS confirmed_tickets
         FROM events e
         LEFT JOIN bookings b ON e.id = b.event_id
         WHERE e.id = $1
         GROUP BY e.id`,
        [eventId]
    );

    return result.rows[0];
}

async function assertInvariant() {
    const event = await state();

    expect(
        event.seats_available + event.confirmed_tickets
    ).toBe(event.total_seats);

    expect(event.seats_available)
        .toBeGreaterThanOrEqual(0);
}

interface HttpResult {
    status: number;
    body: any;
}

async function withGate(
    operations: Array<() => PromiseLike<HttpResult>>,
    options: {
        beforeRequests?: (
            gate: PoolClient
        ) => Promise<void>;

        beforeRelease?: (
            gate: PoolClient
        ) => Promise<void>;

        rollback?: boolean;
    } = {}
): Promise<HttpResult[]> {
    const gate = await testPool.connect();

    let transactionOpen = false;
    let discardConnection = false;

    let pending:
        | Promise<PromiseSettledResult<HttpResult>[]>
        | undefined;

    try {
        await gate.query("BEGIN");
        transactionOpen = true;

        await gate.query(
            "SET LOCAL statement_timeout = '10s'"
        );

        const pid = await gate.query(
            "SELECT pg_backend_pid() AS pid"
        );

        const gatePid = pid.rows[0].pid;

        const locked = await gate.query(
            "SELECT id FROM events WHERE id = $1 FOR UPDATE",
            [eventId]
        );

        expect(locked.rowCount).toBe(1);

        await options.beforeRequests?.(gate);

        pending = Promise.allSettled(
            operations.map(operation =>
                Promise.resolve().then(
                    () => operation()
                )
            )
        );

        const blocked = await waitForBlockedRequests(
            testPool,
            gatePid,
            applicationName,
            operations.length
        );

        expect(new Set(blocked).size)
            .toBeGreaterThanOrEqual(operations.length);

        await options.beforeRelease?.(gate);

        await gate.query(
            options.rollback ? "ROLLBACK" : "COMMIT"
        );

        transactionOpen = false;

        const results = await pending;

        return results.map(result => {
            if (result.status === "rejected") {
                throw result.reason;
            }

            return result.value;
        });
    } finally {
        try {
            if (transactionOpen) {
                await gate.query("ROLLBACK");
            }
        } catch (error) {
            discardConnection = true;
            throw error;
        } finally {
            gate.release(discardConnection);

            if (pending) {
                await pending;
            }
        }
    }
}

describe("Observed PostgreSQL concurrency", () => {
    it("prevents overselling during real lock contention", async () => {
        const results = await withGate([
            () => book(4),
            () => book(3, otherToken)
        ]);

        expect(
            results.map(result => result.status).sort()
        ).toEqual([201, 409]);

        const bookings = await testPool.query(
            "SELECT * FROM bookings WHERE event_id = $1",
            [eventId]
        );

        expect(bookings.rowCount).toBe(1);

        const booking = bookings.rows[0];

        expect(booking.status).toBe("confirmed");

        expect([3, 4]).toContain(booking.tickets);

        expect(booking.total_price_minor).toBe(
            (50000n * BigInt(booking.tickets)).toString()
        );

        await assertInvariant();
    }, 25000);

    it("allows concurrent bookings when both fit", async () => {
        const results = await withGate([
            () => book(2),
            () => book(3, otherToken)
        ]);

        expect(results.map(result => result.status))
            .toEqual([201, 201]);

        expect((await state()).seats_available)
            .toBe(0);

        expect((await state()).confirmed_tickets)
            .toBe(5);

        await assertInvariant();
    }, 25000);

    it("restores seats exactly once during concurrent cancellation", async () => {
        const created = await book(3);

        expect(created.status).toBe(201);

        const bookingId = created.body.data.id;

        const results = await withGate([
            () => cancel(bookingId),
            () => cancel(bookingId)
        ]);

        expect(
            results.map(result => result.status).sort()
        ).toEqual([200, 409]);

        expect((await state()).seats_available)
            .toBe(5);

        const booking = await testPool.query(
            "SELECT * FROM bookings WHERE id = $1",
            [bookingId]
        );

        expect(booking.rows[0].status)
            .toBe("cancelled");

        expect(booking.rows[0].cancelled_at)
            .not.toBeNull();

        expect(booking.rows[0].total_price_minor)
            .toBe("150000");

        await assertInvariant();
    }, 25000);

    it("serializes booking and administrative deletion", async () => {
        const [booking, deletion] = await withGate([
            () => book(2),
            () => removeEvent()
        ]);

        const event = await state();

        if (booking!.status === 201) {
            expect(deletion!.status).toBe(409);
            expect(event.deleted_at).toBeNull();
            expect(event.confirmed_tickets).toBe(2);
        } else {
            expect(booking!.status).toBe(404);
            expect(deletion!.status).toBe(204);
            expect(event.deleted_at).not.toBeNull();
            expect(event.confirmed_tickets).toBe(0);
        }

        await assertInvariant();
    }, 25000);

    it("preserves booking and seat-addition changes", async () => {
        const [booking, addition] = await withGate([
            () => book(3),
            () => addSeats(10)
        ]);

        expect(booking!.status).toBe(201);
        expect(addition!.status).toBe(200);

        expect(await state()).toMatchObject({
            total_seats: 15,
            seats_available: 12,
            confirmed_tickets: 3
        });

        await assertInvariant();
    }, 25000);

    it("uses the current price after waiting for a lock", async () => {
        const [booking] = await withGate(
            [() => book(2)],
            {
                beforeRelease: async gate => {
                    await gate.query(
                        `UPDATE events
                         SET ticket_price_minor = 80000
                         WHERE id = $1`,
                        [eventId]
                    );
                }
            }
        );

        expect(booking!.status).toBe(201);

        expect(booking!.body.data).toMatchObject({
            unitPriceMinor: 80000,
            totalPriceMinor: "160000"
        });

        await assertInvariant();
    }, 25000);

    it("observes restored inventory after a competing rollback", async () => {
        const [booking] = await withGate(
            [() => book(5)],
            {
                beforeRequests: async gate => {
                    await gate.query(
                        `UPDATE events
                         SET seats_available = 1
                         WHERE id = $1`,
                        [eventId]
                    );
                },
                rollback: true
            }
        );

        expect(booking!.status).toBe(201);

        expect((await state()).seats_available)
            .toBe(0);

        await assertInvariant();
    }, 25000);

    it.each(["booking", "cancellation"] as const)(
        "rejects %s when the event starts during a lock wait",
        async operation => {
            let bookingId: number | undefined;

            if (operation === "cancellation") {
                const created = await book(2);
                expect(created.status).toBe(201);
                bookingId = created.body.data.id;
            }

            await testPool.query(
                `UPDATE events
                 SET starts_at =
                     clock_timestamp() + INTERVAL '3 seconds'
                 WHERE id = $1`,
                [eventId]
            );

            const before = await state();

            const [response] = await withGate(
                [
                    () => operation === "booking"
                        ? book(2)
                        : cancel(bookingId!)
                ],
                {
                    beforeRelease: async gate => {
                        const initial = await gate.query(
                            `SELECT starts_at > clock_timestamp()
                                AS future
                             FROM events WHERE id = $1`,
                            [eventId]
                        );

                        expect(initial.rows[0].future)
                            .toBe(true);

                        const deadline = Date.now() + 6000;

                        while (Date.now() < deadline) {
                            const result = await gate.query(
                                `SELECT starts_at <= clock_timestamp()
                                    AS started
                                 FROM events WHERE id = $1`,
                                [eventId]
                            );

                            if (result.rows[0].started) {
                                return;
                            }

                            await new Promise(resolve =>
                                setTimeout(resolve, 25)
                            );
                        }

                        throw new Error(
                            "Event-start boundary not reached"
                        );
                    }
                }
            );

            expect(response!.status).toBe(409);

            expect((await state()).seats_available)
                .toBe(before.seats_available);

            expect((await state()).confirmed_tickets)
                .toBe(before.confirmed_tickets);

            await assertInvariant();
        },
        25000
    );
});

describe("Transactional failure recovery", () => {
    it("rolls back inventory when booking insertion fails", async () => {
        expect(Number.isInteger(eventId)).toBe(true);

        // Test database only: force a real INSERT failure
        // after the service has deducted inventory.
        await testPool.query(`
            ALTER TABLE bookings
            ADD CONSTRAINT test_reject_booking
            CHECK (event_id <> ${eventId})
            NOT VALID
        `);

        try {
            const response = await book(2);

            expect(response.status).toBe(500);

            expect((await state()).seats_available)
                .toBe(5);

            const result = await testPool.query(
                "SELECT id FROM bookings WHERE event_id = $1",
                [eventId]
            );

            expect(result.rowCount).toBe(0);

            await assertInvariant();
        } finally {
            await testPool.query(`
                ALTER TABLE bookings
                DROP CONSTRAINT test_reject_booking
            `);
        }

        expect((await book(2)).status).toBe(201);

        await assertInvariant();
    }, 25000);

    it("rolls back cancellation when seat restoration fails", async () => {
        const created = await book(2);

        expect(created.status).toBe(201);

        const bookingId = created.body.data.id;

        expect(Number.isInteger(eventId)).toBe(true);

        // Force restoration to violate a test-only constraint.
        await testPool.query(`
            ALTER TABLE events
            ADD CONSTRAINT test_reject_restoration
            CHECK (
                id <> ${eventId}
                OR seats_available <= 3
            )
            NOT VALID
        `);

        try {
            const response = await cancel(bookingId);

            expect(response.status).toBe(500);

            const result = await testPool.query(
                "SELECT * FROM bookings WHERE id = $1",
                [bookingId]
            );

            expect(result.rows[0].status)
                .toBe("confirmed");

            expect(result.rows[0].cancelled_at)
                .toBeNull();

            expect(result.rows[0].total_price_minor)
                .toBe("100000");

            expect((await state()).seats_available)
                .toBe(3);

            await assertInvariant();
        } finally {
            await testPool.query(`
                ALTER TABLE events
                DROP CONSTRAINT test_reject_restoration
            `);
        }

        expect((await cancel(bookingId)).status)
            .toBe(200);

        await assertInvariant();
    }, 25000);
});
