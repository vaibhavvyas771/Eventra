import type { Pool } from "pg";

import {
    BookingRepository,
    toBookingResponse
} from "./booking.repository.js";

import {
    EventRepository
} from "../events/event.repository.js";

import { AppError } from "../../shared/app-error.js";
import { withTransaction } from "../../database/transaction.js";

/**
 * Inventory locking protocol:
 *
 * All operations modifying inventory or booking eligibility
 * must lock the associated event row first.
 *
 * Operations requiring an existing booking lock must acquire
 * it only after acquiring the event lock.
 *
 * Eligibility and inventory decisions use post-lock state.
 * All mutations execute through the same transaction client.
 */

export class BookingService {
    constructor(
        private readonly pool: Pool,
        private readonly bookings: BookingRepository,
        private readonly events: EventRepository
    ) {}

    async book(
        userId: number,
        eventId: number,
        tickets: number
    ) {
        return withTransaction(
            this.pool,
            async client => {
                const event = await this.events.lock(
                    client,
                    eventId
                );

                if (!event || event.deleted_at !== null) {
                    throw new AppError(
                        404,
                        "EVENT_NOT_FOUND",
                        "Event not found."
                    );
                }

                const decision =
                    await this.bookings.getDecisionTime(
                        client,
                        eventId
                    );

                if (decision.has_started) {
                    throw new AppError(
                        409,
                        "EVENT_ALREADY_STARTED",
                        "Cannot book tickets for an event that has started."
                    );
                }

                if (tickets > event.seats_available) {
                    throw new AppError(
                        409,
                        "INSUFFICIENT_SEATS",
                        "Not enough seats are available."
                    );
                }

                const totalPriceMinor = (
                    BigInt(event.ticket_price_minor) *
                    BigInt(tickets)
                ).toString();

                const deducted =
                    await this.bookings.deductSeats(
                        client,
                        eventId,
                        tickets
                    );

                if (!deducted) {
                    throw new AppError(
                        409,
                        "INSUFFICIENT_SEATS",
                        "Not enough seats are available."
                    );
                }

                const booking =
                    await this.bookings.create(client, {
                        userId,
                        eventId,
                        tickets,
                        unitPriceMinor:
                            event.ticket_price_minor,
                        totalPriceMinor,
                        bookedAt: decision.now
                    });

                return toBookingResponse(booking);
            }
        );
    }

    async history(userId: number) {
        return this.bookings.findByUser(userId);
    }

    async cancel(
        userId: number,
        bookingId: number
    ) {
        return withTransaction(
            this.pool,
            async client => {
                const existing =
                    await this.bookings.findOwned(
                        client,
                        bookingId,
                        userId
                    );

                if (!existing) {
                    throw new AppError(
                        404,
                        "BOOKING_NOT_FOUND",
                        "Booking not found."
                    );
                }
                

                // Always lock the event before the booking.
                const event = await this.events.lock(
                    client,
                    existing.event_id
                );

                if (!event) {
                    throw new AppError(
                        404,
                        "EVENT_NOT_FOUND",
                        "Event not found."
                    );
                }

                const booking =
                    await this.bookings.lockOwned(
                        client,
                        bookingId,
                        userId
                    );

                if (!booking) {
                    throw new AppError(
                        404,
                        "BOOKING_NOT_FOUND",
                        "Booking not found."
                    );
                }

                if (booking.event_id !== event.id) {
                    throw new Error(
                        "Booking event association invariant violated"
                    );
                }

                if (booking.status === "cancelled") {
                    throw new AppError(
                        409,
                        "BOOKING_ALREADY_CANCELLED",
                        "This booking has already been cancelled."
                    );
                }

                const decision =
                    await this.bookings.getDecisionTime(
                        client,
                        booking.event_id
                    );

                if (
                    decision.has_started ||
                    event.deleted_at !== null
                ) {
                    throw new AppError(
                        409,
                        "CANCELLATION_NOT_ALLOWED",
                        "This booking can no longer be cancelled."
                    );
                }

                const cancelled =
                    await this.bookings.markCancelled(
                        client,
                        bookingId,
                        decision.now
                    );

                await this.bookings.restoreSeats(
                    client,
                    booking.event_id,
                    booking.tickets
                );

                return toBookingResponse(cancelled);
            }
        );
    }
}
