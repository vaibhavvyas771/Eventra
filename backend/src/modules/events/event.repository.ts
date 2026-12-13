import type { Pool, PoolClient } from "pg";

import type {
    CreateEventInput,
    UpdateEventInput
} from "./event.schema.js";

import {
    buildEventSearchQuery,
    type EventSearchFilters
} from "./event-search.query.js";

export interface EventRow {
    id: number;
    event_code: string;
    name: string;
    venue: string;
    category: string;
    starts_at: Date;
    ticket_price_minor: number;
    total_seats: number;
    seats_available: number;
    created_at: Date;
}

export interface LockedEvent extends EventRow {
    deleted_at: Date | null;
    has_started: boolean;
}

export function toEventResponse(row: EventRow) {
    return {
        id: row.id,
        eventCode: row.event_code,
        name: row.name,
        venue: row.venue,
        category: row.category,
        startsAt: row.starts_at.toISOString(),
        ticketPriceMinor: row.ticket_price_minor,
        totalSeats: row.total_seats,
        seatsAvailable: row.seats_available,
        createdAt: row.created_at.toISOString()
    };
}

export class EventRepository {
    constructor(private readonly pool: Pool) {}

    async create(input: CreateEventInput): Promise<EventRow> {
        const result = await this.pool.query<EventRow>(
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
             VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
             RETURNING *`,
            [
                input.eventCode,
                input.name,
                input.venue,
                input.category,
                input.startsAt,
                input.ticketPriceMinor,
                input.totalSeats
            ]
        );

        return result.rows[0]!;
    }

    async search(
        filters: EventSearchFilters
    ): Promise<EventRow[]> {
        const query = buildEventSearchQuery(filters);

        const result = await this.pool.query<EventRow>(
            query
        );

        return result.rows;
    }

    async lock(
        client: PoolClient,
        id: number
    ): Promise<LockedEvent | undefined> {
        const result = await client.query<
            EventRow & { deleted_at: Date | null }
        >(
            "SELECT * FROM events WHERE id = $1 FOR UPDATE",
            [id]
        );

        const event = result.rows[0];

        if (!event) {
            return undefined;
        }

        const timing = await client.query<{
            has_started: boolean;
        }>(
            `SELECT starts_at <= clock_timestamp()
                AS has_started
             FROM events WHERE id = $1`,
            [id]
        );

        return {
            ...event,
            has_started: timing.rows[0]!.has_started
        };
    }

    async update(
        client: PoolClient,
        id: number,
        input: UpdateEventInput
    ): Promise<EventRow> {
        const result = await client.query<EventRow>(
            `UPDATE events
             SET event_code = $1,
                 name = $2,
                 venue = $3,
                 category = $4,
                 starts_at = $5,
                 ticket_price_minor = $6
             WHERE id = $7
             RETURNING *`,
            [
                input.eventCode,
                input.name,
                input.venue,
                input.category,
                input.startsAt,
                input.ticketPriceMinor,
                id
            ]
        );

        return result.rows[0]!;
    }

    async scheduleChanged(
        client: PoolClient,
        id: number,
        startsAt: string
    ): Promise<boolean> {
        const result = await client.query<{
            changed: boolean;
        }>(
            `SELECT starts_at <> $2::timestamptz AS changed
             FROM events WHERE id = $1`,
            [id, startsAt]
        );

        return result.rows[0]!.changed;
    }

    async isFuture(
        client: PoolClient,
        startsAt: string
    ): Promise<boolean> {
        const result = await client.query<{
            future: boolean;
        }>(
            "SELECT $1::timestamptz > clock_timestamp() AS future",
            [startsAt]
        );

        return result.rows[0]!.future;
    }

    async hasConfirmedBookings(
        client: PoolClient,
        id: number
    ): Promise<boolean> {
        const result = await client.query<{
            exists: boolean;
        }>(
            `SELECT EXISTS (
                SELECT 1 FROM bookings
                WHERE event_id = $1
                  AND status = 'confirmed'
             ) AS exists`,
            [id]
        );

        return result.rows[0]!.exists;
    }

    async softDelete(
        client: PoolClient,
        id: number
    ): Promise<void> {
        await client.query(
            `UPDATE events
             SET deleted_at = clock_timestamp()
             WHERE id = $1`,
            [id]
        );
    }

    async addSeats(
        client: PoolClient,
        id: number,
        seats: number
    ): Promise<EventRow> {
        const result = await client.query<EventRow>(
            `UPDATE events
             SET total_seats = total_seats + $1,
                 seats_available = seats_available + $1
             WHERE id = $2
             RETURNING *`,
            [seats, id]
        );

        return result.rows[0]!;
    }
}
