
import type { RequestHandler } from "express";
import { AppError } from "../shared/app-error.js";

export const requireAdmin: RequestHandler = (
    req,
    res,
    next
) => {
    if (!req.user) {
        res.setHeader("WWW-Authenticate", "Bearer");

        throw new AppError(
            401,
            "UNAUTHORIZED",
            "Authentication is required."
        );
    }

    if (req.user.role !== "admin") {
        throw new AppError(
            403,
            "FORBIDDEN",
            "Administrator access is required."
        );
    }

    next();
};
