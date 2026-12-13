import { Router } from "express";
import type { Pool } from "pg";

import { AuthRepository } from "./auth.repository.js";
import { AuthService } from "./auth.service.js";
import { AuthController } from "./auth.controller.js";

export function createAuthRouter(
    pool: Pool,
    jwtSecret: string
) {
    const router = Router();

    const repository = new AuthRepository(pool);

    const service = new AuthService(
        repository,
        jwtSecret
    );

    const controller = new AuthController(service);

    router.post("/register", controller.register);
    router.post("/login", controller.login);

    return router;
}
