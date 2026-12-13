import type { Pool } from "pg";

import { registerSchema } from "./auth.schema.js";
import { hashPassword } from "./password.js";

export async function provisionAdmin(
    pool: Pool,
    input: unknown
): Promise<void> {
    const data = registerSchema.parse(input);

    const passwordHash = await hashPassword(
        data.password
    );

    const result = await pool.query(
        `INSERT INTO users (
            name, email, password_hash, role
         )
         VALUES ($1, $2, $3, 'admin')
         ON CONFLICT ON CONSTRAINT users_email_unique
         DO NOTHING
         RETURNING id`,
        [
            data.name,
            data.email,
            passwordHash
        ]
    );

    if (result.rowCount === 1) {
        return;
    }

    const existing = await pool.query(
        "SELECT role FROM users WHERE email = $1",
        [data.email]
    );

    if (existing.rows[0]?.role !== "admin") {
        throw new Error(
            "Cannot provision administrator for an existing regular account"
        );
    }
}
