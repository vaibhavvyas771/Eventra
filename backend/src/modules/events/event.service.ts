import type { Pool } from "pg";

import {
    EventRepository,
    toEventResponse,
    type LockedEvent
} from "./event.repository.js";

import {
    MAX_INTEGER,
    type CreateEventInput,
    type UpdateEventInput
} from "./event.schema.js";

import type {
    EventSearchFilters
} from "./event-search.query.js";

import { AppError } from "../../shared/app-error.js";
import { withTransaction } from "../../database/transaction.js";

function translateEventError(error: unknown): never {
    if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        "constraint" in error &&
        error.code === "23505" &&
        error.constraint === "events_event_code_unique"
    ) {
        throw new AppError(
            409,
            "EVENT_CODE_CONFLICT",
            "An event with this code already exists."
        );
    }

    throw error;
}

function requireActiveEvent(
    event: LockedEvent | undefined
): LockedEvent {
    if (!event || event.deleted_at !== null) {
        throw new AppError(
            404,
            "EVENT_NOT_FOUND",
            "Event not found."
        );
    }

    return event;
}

export class EventService {
    constructor(
        private readonly repository: EventRepository,
        private readonly pool: Pool
    ) {}

    async create(input: CreateEventInput) {
        if (Date.parse(input.startsAt) <= Date.now()) {
            throw new AppError(
                400,
                "VALIDATION_ERROR",
                "Event start time must be in the future."
            );
        }

        try {
            const event = await this.repository.create(input);

            return toEventResponse(event);
        } catch (error) {
            return translateEventError(error);
        }
    }

    async search(filters: EventSearchFilters = {}) {
        const events = await this.repository.search(filters);

        return events.map(toEventResponse);
    }

    async update(
        id: number,
        input: UpdateEventInput
    ) {
        try {
            return await withTransaction(
                this.pool,
                async client => {
                    const event = requireActiveEvent(
                        await this.repository.lock(client, id)
                    );

                    const changed =
                        await this.repository.scheduleChanged(
                            client,
                            id,
                            input.startsAt
                        );

                    if (
                        changed &&
                        (
                            event.has_started ||
                            !(await this.repository.isFuture(
                                client,
                                input.startsAt
                            ))
                        )
                    ) {
                        throw new AppError(
                            409,
                            "INVALID_EVENT_RESCHEDULE",
                            "The event cannot be rescheduled."
                        );
                    }

                    const updated =
                        await this.repository.update(
                            client,
                            id,
                            input
                        );

                    return toEventResponse(updated);
                }
            );
        } catch (error) {
            return translateEventError(error);
        }
    }

    async remove(id: number): Promise<void> {
        await withTransaction(
            this.pool,
            async client => {
                const event = requireActiveEvent(
                    await this.repository.lock(client, id)
                );

                if (
                    !event.has_started &&
                    await this.repository.hasConfirmedBookings(
                        client,
                        id
                    )
                ) {
                    throw new AppError(
                        409,
                        "EVENT_HAS_CONFIRMED_BOOKINGS",
                        "Cannot delete an upcoming event with confirmed bookings."
                    );
                }

                await this.repository.softDelete(
                    client,
                    id
                );
            }
        );
    }

    async addSeats(id: number, seats: number) {
        return withTransaction(
            this.pool,
            async client => {
                const event = requireActiveEvent(
                    await this.repository.lock(client, id)
                );

                if (event.has_started) {
                    throw new AppError(
                        409,
                        "EVENT_ALREADY_STARTED",
                        "Cannot add seats to an event that has started."
                    );
                }

                if (event.total_seats > MAX_INTEGER - seats) {
                    throw new AppError(
                        409,
                        "SEAT_CAPACITY_EXCEEDED",
                        "The requested capacity exceeds the supported limit."
                    );
                }

                const updated = await this.repository.addSeats(
                    client,
                    id,
                    seats
                );

                return toEventResponse(updated);
            }
        );
    }
}
