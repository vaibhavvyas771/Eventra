
import { afterAll, describe, expect, it } from "vitest";
import { testPool } from "./helpers/database.js";
import { withTransaction } from "../src/database/transaction.js";

describe("Database transactions", () => {
    it("commits successful operations", async () => {
        try {
            await withTransaction(testPool, async client => {
                await client.query(
                    `INSERT INTO users
                     (name, email, password_hash)
                     VALUES ($1, $2, $3)`,
                    ["Test", "commit@example.com", "hash"]
                );
            });

            const result = await testPool.query(
                "SELECT id FROM users WHERE email = $1",
                ["commit@example.com"]
            );

            expect(result.rowCount).toBe(1);
        } finally {
            await testPool.query(
                "DELETE FROM users WHERE email = $1",
                ["commit@example.com"]
            );
        }
    });

    it("rolls back unsuccessful operations", async () => {
        try {
            await expect(
                withTransaction(testPool, async client => {
                    await client.query(
                        `INSERT INTO users
                         (name, email, password_hash)
                         VALUES ($1, $2, $3)`,
                        ["Test", "rollback@example.com", "hash"]
                    );

                    throw new Error("Simulated failure");
                })
            ).rejects.toThrow("Simulated failure");

            const result = await testPool.query(
                "SELECT id FROM users WHERE email = $1",
                ["rollback@example.com"]
            );

            expect(result.rowCount).toBe(0);
        } finally {
            await testPool.query(
                "DELETE FROM users WHERE email = $1",
                ["rollback@example.com"]
            );
        }
    });
});

afterAll(async () => {
    await testPool.end();
});
