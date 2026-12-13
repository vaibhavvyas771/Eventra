import type { Request, Response } from "express";

import type { EventService } from "./event.service.js";

import {
    createEventSchema,
    updateEventSchema,
    eventSearchSchema,
    eventIdSchema,
    addSeatsSchema
} from "./event.schema.js";

export class EventController {
    constructor(
        private readonly service: EventService
    ) {}

    create = async (req: Request, res: Response) => {
        const input = createEventSchema.parse(req.body);

        const data = await this.service.create(input);

        res.status(201).json({ data });
    };

    list = async (_req: Request, res: Response) => {
        const data = await this.service.search();

        res.status(200).json({ data });
    };

    search = async (req: Request, res: Response) => {
        const filters = eventSearchSchema.parse(req.query);

        const data = await this.service.search(filters);

        res.status(200).json({ data });
    };

    update = async (req: Request, res: Response) => {
        const id = eventIdSchema.parse(req.params.id);

        const input = updateEventSchema.parse(req.body);

        const data = await this.service.update(id, input);

        res.status(200).json({ data });
    };

    remove = async (req: Request, res: Response) => {
        const id = eventIdSchema.parse(req.params.id);

        await this.service.remove(id);

        res.status(204).end();
    };

    addSeats = async (req: Request, res: Response) => {
        const id = eventIdSchema.parse(req.params.id);

        const { seats } = addSeatsSchema.parse(req.body);

        const data = await this.service.addSeats(id, seats);

        res.status(200).json({ data });
    };
}
