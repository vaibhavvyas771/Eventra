import { Router } from "express";
import type { Pool } from "pg";

import { EventRepository } from "./event.repository.js";
import { EventService } from "./event.service.js";
import { EventController } from "./event.controller.js";

import { authenticate } from "../../middleware/authenticate.js";
import { requireAdmin } from "../../middleware/require-admin.js";

export function createEventRouter(
    pool: Pool,
    jwtSecret: string
) {
    const router = Router();

    const repository = new EventRepository(pool);

    const service = new EventService(repository, pool);

    const controller = new EventController(service);

    router.use(authenticate(pool, jwtSecret));

    router.get("/", controller.list);

    router.get("/search", controller.search);

    router.post(
        "/",
        requireAdmin,
        controller.create
    );

    router.put(
        "/:id",
        requireAdmin,
        controller.update
    );

    router.delete(
        "/:id",
        requireAdmin,
        controller.remove
    );

    router.post(
        "/:id/add-seats",
        requireAdmin,
        controller.addSeats
    );

    return router;
}
