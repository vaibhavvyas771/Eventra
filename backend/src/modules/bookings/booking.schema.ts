import { z } from "zod";

export const bookTicketsSchema = z.strictObject({
    tickets: z.number()
        .int()
        .min(1)
        .max(2147483647)
});

export const bookingIdSchema = z.string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(
        z.number()
            .int()
            .min(1)
            .max(2147483647)
    );
