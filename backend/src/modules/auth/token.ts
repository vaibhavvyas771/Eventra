import jwt from "jsonwebtoken";
import { z } from "zod";

const claimsSchema = z.object({
    sub: z.string().regex(/^[1-9]\d*$/),
    iss: z.literal("eventra-api"),
    aud: z.literal("eventra-api"),
    iat: z.number().int().nonnegative(),
    exp: z.number().int().positive()
});

export function validateSecret(secret: string): void {
    if (!/^[a-fA-F0-9]{64}$/.test(secret)) {
        throw new Error(
            "JWT_SECRET must contain 64 hexadecimal characters"
        );
    }
}

export function signToken(
    userId: number,
    secret: string
): string {
    return jwt.sign({}, secret, {
        algorithm: "HS256",
        subject: String(userId),
        issuer: "eventra-api",
        audience: "eventra-api",
        expiresIn: "30m"
    });
}

export function verifyToken(
    token: string,
    secret: string
): number {
    const decoded = jwt.verify(token, secret, {
        algorithms: ["HS256"],
        issuer: "eventra-api",
        audience: "eventra-api"
    });

    const claims = claimsSchema.parse(decoded);
    const now = Math.floor(Date.now() / 1000);

    if (
        claims.exp <= claims.iat ||
        claims.iat > now ||
        claims.exp - claims.iat > 1800
    ) {
        throw new Error("Invalid token timestamps");
    }

    const userId = Number(claims.sub);

    if (
        !Number.isSafeInteger(userId) ||
        userId > 2147483647
    ) {
        throw new Error("Invalid token subject");
    }

    return userId;
}
