import type { Request, Response } from "express";
import type { AuthService } from "./auth.service.js";

import {
    registerSchema,
    loginSchema
} from "./auth.schema.js";

export class AuthController {
    constructor(
        private readonly service: AuthService
    ) {}

    register = async (
        req: Request,
        res: Response
    ) => {
        const input = registerSchema.parse(req.body);

        const user = await this.service.register(input);

        res.status(201).json({ user });
    };

    login = async (
        req: Request,
        res: Response
    ) => {
        const input = loginSchema.parse(req.body);

        const result = await this.service.login(input);

        res.status(200).json(result);
    };
}
