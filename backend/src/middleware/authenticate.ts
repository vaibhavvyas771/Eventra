import type { RequestHandler } from "express";
import type { Pool } from "pg";

export function authenticate(
    _pool: Pool,
    _secret: string
): RequestHandler {
    return (_req, _res, next) => {
        next();
    };
}