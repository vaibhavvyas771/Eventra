import {
    afterAll,
    beforeEach,
    describe,
    expect,
    it
} from "vitest";

import argon2 from "argon2";
import { testPool } from "./helpers/database.js";
import { provisionAdmin } from "../src/modules/auth/admin.js";

const email = "seed-test@example.com";
const password = "A secure admin test password";

async function cleanup() {
    await testPool.query(
        "DELETE FROM users WHERE email = $1",
        [email]
    );
}

beforeEach(cleanup);

afterAll(async () => {
    try {
        await cleanup();
    } finally {
        await testPool.end();
    }
});

describe("Administrator provisioning", () => {
    it("creates an administrator with a hashed password", async () => {
        await provisionAdmin(testPool, {
            name: "Administrator",
            email,
            password
        });

        const result = await testPool.query(
            "SELECT * FROM users WHERE email = $1",
            [email]
        );

        expect(result.rows[0].role).toBe("admin");

        expect(
            await argon2.verify(
                result.rows[0].password_hash,
                password
            )
        ).toBe(true);
    });

    it("preserves existing administrator credentials", async () => {
        const input = {
            name: "Administrator",
            email,
            password
        };

        await provisionAdmin(testPool, input);

        await provisionAdmin(testPool, {
            ...input,
            password: "A different secure password"
        });

        const result = await testPool.query(
            "SELECT * FROM users WHERE email = $1",
            [email]
        );

        expect(result.rowCount).toBe(1);

        expect(
            await argon2.verify(
                result.rows[0].password_hash,
                password
            )
        ).toBe(true);
    });

    it("never silently promotes a regular user", async () => {
        await testPool.query(
            `INSERT INTO users
             (name, email, password_hash)
             VALUES ($1, $2, $3)`,
            ["Regular User", email, "test-hash"]
        );

        await expect(
            provisionAdmin(testPool, {
                name: "Administrator",
                email,
                password
            })
        ).rejects.toThrow();

        const result = await testPool.query(
            "SELECT role FROM users WHERE email = $1",
            [email]
        );

        expect(result.rows[0].role).toBe("user");
    });

    it("rejects invalid administrator credentials", async () => {
        await expect(
            provisionAdmin(testPool, {
                name: "Administrator",
                email,
                password: "short"
            })
        ).rejects.toThrow();

        const result = await testPool.query(
            "SELECT id FROM users WHERE email = $1",
            [email]
        );

        expect(result.rowCount).toBe(0);
    });
});
