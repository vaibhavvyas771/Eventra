import { rateLimit } from "express-rate-limit";

export function createAuthRateLimiter(limit: number) {
    return rateLimit({
        windowMs: 15 * 60 * 1000,

        limit,

        standardHeaders: "draft-8",

        legacyHeaders: false,

        message: {
            error: {
                code: "RATE_LIMIT_EXCEEDED",
                message:
                    "Too many requests. Please try again later."
            }
        }
    });
}
