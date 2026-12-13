import type { Pool, PoolClient } from "pg";

export interface BookingRow {
    id: number;
    user_id: number;
    event_id: number;
    tickets: number;
    unit_price_minor: number;
    total_price_minor: string;
    status: "confirmed" | "cancelled";
    booked_at: Date;
    cancelled_at: Date | null;
}

interface BookingHistoryRow extends BookingRow {
    event_code: string;
    event_name: string;
    venue: string;
    category: string;
    starts_at: Date;
    deleted_at: Date | null;
    can_cancel: boolean;
}

export function toBookingResponse(row: BookingRow) {
    return {
        id: row.id,
        userId: row.user_id,
        eventId: row.event_id,
        tickets: row.tickets,
        unitPriceMinor: row.unit_price_minor,
        totalPriceMinor: row.total_price_minor,
        status: row.status,
        bookedAt: row.booked_at.toISOString(),
        cancelledAt: row.cancelled_at?.toISOString() ?? null
    };
}

export class BookingRepository {
    constructor(private readonly pool: Pool) {}

    async getDecisionTime(
        client: PoolClient,
        eventId: number
    ): Promise<{
        now: string;
        has_started: boolean;
    }> {
        const result = await client.query<{
            now: string;
            has_started: boolean;
        }>(
            `SELECT
                statement_timestamp()::text AS now,
                starts_at <= statement_timestamp()
                    AS has_started
             FROM events
             WHERE id = $1`,
            [eventId]
        );

        return result.rows[0]!;
    }

    async deductSeats(
        client: PoolClient,
        eventId: number,
        tickets: number
    ): Promise<boolean> {
        const result = await client.query(
            `UPDATE events
             SET seats_available = seats_available - $1
             WHERE id = $2
               AND seats_available >= $1`,
            [tickets, eventId]
        );

        return result.rowCount === 1;
    }

    async restoreSeats(
    client: PoolClient,
    eventId: number,
    tickets: number
    ): Promise<void> {
        const result = await client.query(
            `UPDATE events
            SET seats_available = seats_available + $1
            WHERE id = $2
            AND seats_available <= total_seats - $1`,
            [tickets, eventId]
        );

        if (result.rowCount !== 1) {
            throw new Error(
                "Inventory restoration invariant violated"
            );
        }
    }

    async create(
        client: PoolClient,
        input: {
            userId: number;
            eventId: number;
            tickets: number;
            unitPriceMinor: number;
            totalPriceMinor: string;
            bookedAt: string;
        }
    ): Promise<BookingRow> {
        const result = await client.query<BookingRow>(
            `INSERT INTO bookings (
                user_id,
                event_id,
                tickets,
                unit_price_minor,
                total_price_minor,
                booked_at
             )
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [
                input.userId,
                input.eventId,
                input.tickets,
                input.unitPriceMinor,
                input.totalPriceMinor,
                input.bookedAt
            ]
        );

        return result.rows[0]!;
    }

    async findOwned(
        client: PoolClient,
        bookingId: number,
        userId: number
    ): Promise<BookingRow | undefined> {
        const result = await client.query<BookingRow>(
            `SELECT * FROM bookings
             WHERE id = $1 AND user_id = $2`,
            [bookingId, userId]
        );

        return result.rows[0];
    }

    async lockOwned(
        client: PoolClient,
        bookingId: number,
        userId: number
    ): Promise<BookingRow | undefined> {
        const result = await client.query<BookingRow>(
            `SELECT * FROM bookings
             WHERE id = $1 AND user_id = $2
             FOR UPDATE`,
            [bookingId, userId]
        );

        return result.rows[0];
    }

    async markCancelled(
    client: PoolClient,
    bookingId: number,
    cancelledAt: string
    ): Promise<BookingRow> {
            const result = await client.query<BookingRow>(
                `UPDATE bookings
                SET status = 'cancelled',
                    cancelled_at = $2
                WHERE id = $1
                AND status = 'confirmed'
                RETURNING *`,
                [bookingId, cancelledAt]
            );

            const booking = result.rows[0];

            if (result.rowCount !== 1 || !booking) {
                throw new Error(
                    "Booking status transition invariant violated"
                );
            }

            return booking;
        }

    async findByUser(userId: number) {
        const result =
            await this.pool.query<BookingHistoryRow>(
                `SELECT
                    b.*,
                    e.event_code,
                    e.name AS event_name,
                    e.venue,
                    e.category,
                    e.starts_at,
                    e.deleted_at,
                    (
                        b.status = 'confirmed'
                        AND e.deleted_at IS NULL
                        AND e.starts_at > statement_timestamp()
                    ) AS can_cancel
                 FROM bookings b
                 INNER JOIN events e
                    ON e.id = b.event_id
                 WHERE b.user_id = $1
                 ORDER BY b.booked_at DESC, b.id DESC`,
                [userId]
            );

        return result.rows.map(row => ({
            ...toBookingResponse(row),

            canCancel: row.can_cancel,

            event: {
                id: row.event_id,
                eventCode: row.event_code,
                name: row.event_name,
                venue: row.venue,
                category: row.category,
                startsAt: row.starts_at.toISOString(),
                isDeleted: row.deleted_at !== null
            }
        }));
    }
}
