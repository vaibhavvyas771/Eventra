import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { AppError } from "../shared/app-error.js";

export const errorHandler: ErrorRequestHandler = (
    error,
    _req,
    res,
    next
) => {
    if (res.headersSent) {
        next(error);
        return;
    }

    if (error instanceof ZodError) {
        res.status(400).json({
            error: {
                code: "VALIDATION_ERROR",
                message: "Invalid request data.",
                details: error.issues.map(issue => ({
                    field: issue.path.join("."),
                    message: issue.message
                }))
            }
        });
        return;
    }

    if (error instanceof AppError) {
        res.status(error.statusCode).json({
            error: {
                code: error.code,
                message: error.message
            }
        });
        return;
    }

    if (error?.type === "entity.parse.failed") {
        res.status(400).json({
            error: {
                code: "INVALID_JSON",
                message: "Invalid JSON request body."
            }
        });
        return;
    }

    if (error?.type === "entity.too.large") {
        res.status(413).json({
            error: {
                code: "PAYLOAD_TOO_LARGE",
                message: "Request body is too large."
            }
        });
        return;
    }

    console.error("Unexpected application error");

    res.status(500).json({
        error: {
            code: "INTERNAL_ERROR",
            message: "An unexpected error occurred."
        }
    });
};
