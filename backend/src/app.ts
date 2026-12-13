import express from "express";
import cors from "cors";
import helmet from "helmet";
import type { Pool } from "pg";

import {
    createAuthRouter
} from "./modules/auth/auth.routes.js";

import {
    createEventRouter
} from "./modules/events/event.routes.js";

import {
    createBookingRouter
} from "./modules/bookings/booking.routes.js";

import {
    validateSecret
} from "./modules/auth/token.js";

import {
    errorHandler
} from "./middleware/error-handler.js";

export function createApp(
    pool?: Pool,
    jwtSecret?: string
) {
    const app = express();

    app.disable("x-powered-by");

    app.use(helmet());

    app.use(cors({
        origin: process.env.FRONTEND_ORIGIN
            ?? "http://localhost:5173"
    }));

    app.use(express.json({
        limit: "16kb"
    }));

    app.get("/api/health", (_req, res) => {
        res.status(200).json({
            status: "ok"
        });
    });

    if (pool) {
        validateSecret(jwtSecret ?? "");

        app.use(
            "/api/auth",
            createAuthRouter(pool, jwtSecret!)
        );

        app.use(
            "/api",
            createBookingRouter(pool, jwtSecret!)
        );

        app.use(
            "/api/events",
            createEventRouter(pool, jwtSecret!)
        );
    }

    app.use(errorHandler);

    return app;
}
