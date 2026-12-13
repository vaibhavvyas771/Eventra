import type { Request, Response } from "express";

import type {
    BookingService
} from "./booking.service.js";

import {
    bookTicketsSchema,
    bookingIdSchema
} from "./booking.schema.js";

import {
    eventIdSchema
} from "../events/event.schema.js";

import { AppError } from "../../shared/app-error.js";

function authenticatedUserId(req: Request): number {
    if (!req.user) {
        throw new AppError(
            401,
            "UNAUTHORIZED",
            "Authentication is required."
        );
    }

    return req.user.id;
}

export class BookingController {
    constructor(
        private readonly service: BookingService
    ) {}

    book = async (req: Request, res: Response) => {
        const userId = authenticatedUserId(req);

        const eventId = eventIdSchema.parse(
            req.params.id
        );

        const { tickets } = bookTicketsSchema.parse(
            req.body
        );

        const data = await this.service.book(
            userId,
            eventId,
            tickets
        );

        res.status(201).json({ data });
    };

    history = async (req: Request, res: Response) => {
        const userId = authenticatedUserId(req);

        const data = await this.service.history(userId);

        res.status(200).json({ data });
    };

    cancel = async (req: Request, res: Response) => {
        const userId = authenticatedUserId(req);

        const bookingId = bookingIdSchema.parse(
            req.params.id
        );

        const data = await this.service.cancel(
            userId,
            bookingId
        );

        res.status(200).json({ data });
    };
}
