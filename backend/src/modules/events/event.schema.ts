import { z } from "zod";

export const MAX_INTEGER = 2147483647;

const integer = z.number()
    .int()
    .min(0)
    .max(MAX_INTEGER);

const timestamp = z.iso.datetime({
    offset: true
});

const metadataSchema = z.strictObject({
    eventCode: z.string()
        .trim()
        .toUpperCase()
        .min(1)
        .max(64)
        .regex(/^[A-Z0-9_-]+$/),

    name: z.string().trim().min(1).max(200),

    venue: z.string().trim().min(1).max(200),

    category: z.string()
        .trim()
        .toLowerCase()
        .min(1)
        .max(64),

    startsAt: timestamp,

    ticketPriceMinor: integer
});

export const createEventSchema = metadataSchema.extend({
    totalSeats: integer
});

export const updateEventSchema = metadataSchema;

export const addSeatsSchema = z.strictObject({
    seats: integer.min(1)
});

export const eventIdSchema = z.string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(integer.min(1));

const queryInteger = z.string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(integer);

export const eventSearchSchema = z.strictObject({
    name: z.string().trim().min(1).max(200).optional(),

    venue: z.string().trim().min(1).max(200).optional(),

    category: z.string().trim().min(1).max(64).optional(),

    dateFrom: timestamp.optional(),

    dateTo: timestamp.optional(),

    minPriceMinor: queryInteger.optional(),

    maxPriceMinor: queryInteger.optional()
}).superRefine((filters, context) => {
    if (
        filters.minPriceMinor !== undefined &&
        filters.maxPriceMinor !== undefined &&
        filters.minPriceMinor > filters.maxPriceMinor
    ) {
        context.addIssue({
            code: "custom",
            path: ["maxPriceMinor"],
            message: "Maximum price cannot be below minimum price"
        });
    }

    if (
        filters.dateFrom &&
        filters.dateTo &&
        Date.parse(filters.dateFrom) >= Date.parse(filters.dateTo)
    ) {
        context.addIssue({
            code: "custom",
            path: ["dateTo"],
            message: "End date must follow start date"
        });
    }
});

export type CreateEventInput =
    z.infer<typeof createEventSchema>;

export type UpdateEventInput =
    z.infer<typeof updateEventSchema>;
