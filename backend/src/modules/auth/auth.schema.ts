import { z } from "zod";

const emailSchema = z.string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.email());

export const registerSchema = z.strictObject({
    name: z.string().trim().min(1).max(100),
    email: emailSchema,
    password: z.string().min(15).max(128)
});

export const loginSchema = z.strictObject({
    email: emailSchema,
    password: z.string().min(1).max(128)
});

export type RegisterInput =
    z.infer<typeof registerSchema>;

export type LoginInput =
    z.infer<typeof loginSchema>;
