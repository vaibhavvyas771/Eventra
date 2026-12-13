import express from "express";
import type { Pool } from "pg";

export function createApp(
    _pool?: Pool,
    _jwtSecret?: string
) {
    const app = express();

    app.get("/api/health", (_req, res) => {
        res.status(200).json({
            status: "ok"
        });
    });

    return app;
}
