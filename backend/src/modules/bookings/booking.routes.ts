import { Router } from "express";
import type { Pool } from "pg";

import {
    BookingRepository
} from "./booking.repository.js";

import {
    EventRepository
} from "../events/event.repository.js";

import { BookingService } from "./booking.service.js";
import { BookingController } from "./booking.controller.js";

import {
    authenticate
} from "../../middleware/authenticate.js";

export function createBookingRouter(
    pool: Pool,
    jwtSecret: string
) {
    const router = Router();

    const bookings = new BookingRepository(pool);
    const events = new EventRepository(pool);

    const service = new BookingService(
        pool,
        bookings,
        events
    );

    const controller = new BookingController(service);

    const auth = authenticate(pool, jwtSecret);

    router.post(
        "/events/:id/book",
        auth,
        controller.book
    );

    router.get(
        "/bookings/me",
        auth,
        controller.history
    );

    router.post(
        "/bookings/:id/cancel",
        auth,
        controller.cancel
    );

    return router;
}
