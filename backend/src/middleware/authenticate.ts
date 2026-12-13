
import type { RequestHandler } from "express";
import type { Pool } from "pg";

import {
    AuthRepository,
    type PublicUser
} from "../modules/auth/auth.repository.js";

import { verifyToken } from "../modules/auth/token.js";
import { AppError } from "../shared/app-error.js";

declare global {
    namespace Express {
        interface Request {
            user?: PublicUser;
        }
    }
}

export function authenticate(
    pool: Pool,
    secret: string
): RequestHandler {
    const repository = new AuthRepository(pool);

    return async (req, res, next) => {
        function unauthorized(): never {
            res.setHeader(
                "WWW-Authenticate",
                "Bearer"
            );

            throw new AppError(
                401,
                "UNAUTHORIZED",
                "Authentication is required."
            );
        }

        const authorization = req.headers.authorization;

        const match = authorization?.match(
            /^Bearer ([^\s]+)$/i
        );

        const token = match?.[1];

        if (!token) {
            return unauthorized();
        }

        let userId: number;

        try {
            userId = verifyToken(token, secret);
        } catch {
            return unauthorized();
        }

        const user = await repository.findById(userId);

        if (!user) {
            return unauthorized();
        }

        req.user = user;

        next();
    };
}
