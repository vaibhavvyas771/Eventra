
import { afterAll, describe, expect, it } from "vitest";
import { testPool } from "./helpers/database.js";

describe("PostgreSQL connectivity", () => {
    it("connects to the dedicated test database", async () => {
        const result = await testPool.query(
            "SELECT current_database() AS name"
        );

        expect(result.rows[0].name).toBe("eventra_test");
    });
});

describe("Users schema", () => {
    it("persists a user with an automatically generated ID and default role", async () => {
        const client = await testPool.connect();

        try {
            await client.query("BEGIN");

            const result = await client.query(
                `INSERT INTO users (name, email, password_hash)
                 VALUES ($1, $2, $3)
                 RETURNING id, name, email, role`,
                ["Test User", "test@example.com", "test-hash"]
            );

            expect(result.rows[0]).toMatchObject({
                name: "Test User",
                email: "test@example.com",
                role: "user"
            });

            expect(result.rows[0].id).toBeGreaterThan(0);
        } finally {
            try {
                await client.query("ROLLBACK");
            } finally {
                client.release();
            }
        }
    });
});

afterAll(async () => {
    await testPool.end();
});
