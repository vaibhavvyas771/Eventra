
import {
    afterAll,
    beforeAll,
    describe,
    expect,
    it
} from "vitest";

import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";

import { testPool } from "./helpers/database.js";
import { authenticate } from "../src/middleware/authenticate.js";
import { requireAdmin } from "../src/middleware/require-admin.js";
import { errorHandler } from "../src/middleware/error-handler.js";
import { signToken } from "../src/modules/auth/token.js";

const secret = "a".repeat(64);

let userId: number;
let adminId: number;

const app = express();

app.get(
    "/protected",
    authenticate(testPool, secret),
    (_req, res) => {
        res.status(200).json({ allowed: true });
    }
);

app.get(
    "/admin",
    authenticate(testPool, secret),
    requireAdmin,
    (_req, res) => {
        res.status(200).json({ allowed: true });
    }
);

app.use(errorHandler);

beforeAll(async () => {
    const user = await testPool.query(
        `INSERT INTO users
         (name, email, password_hash, role)
         VALUES ($1, $2, $3, 'user')
         RETURNING id`,
        ["Test User", "guard-user@example.com", "test-hash"]
    );

    const admin = await testPool.query(
        `INSERT INTO users
         (name, email, password_hash, role)
         VALUES ($1, $2, $3, 'admin')
         RETURNING id`,
        ["Test Admin", "guard-admin@example.com", "test-hash"]
    );

    userId = user.rows[0].id;
    adminId = admin.rows[0].id;
});

afterAll(async () => {
    try {
        await testPool.query(
            `DELETE FROM users
             WHERE email IN ($1, $2)`,
            [
                "guard-user@example.com",
                "guard-admin@example.com"
            ]
        );
    } finally {
        await testPool.end();
    }
});

describe("JWT authentication", () => {
    it("rejects requests without a token", async () => {
        const response = await request(app)
            .get("/protected");

        expect(response.status).toBe(401);

        expect(
            response.headers["www-authenticate"]
        ).toBe("Bearer");
    });

    it("rejects malformed tokens", async () => {
        const response = await request(app)
            .get("/protected")
            .set("Authorization", "Bearer invalid-token");

        expect(response.status).toBe(401);
    });

    it("accepts a valid token", async () => {
        const response = await request(app)
            .get("/protected")
            .set(
                "Authorization",
                `Bearer ${signToken(userId, secret)}`
            );

        expect(response.status).toBe(200);
    });

    it("rejects expired tokens", async () => {
        const token = jwt.sign({}, secret, {
            algorithm: "HS256",
            subject: String(userId),
            issuer: "eventra-api",
            audience: "eventra-api",
            expiresIn: -1
        });

        const response = await request(app)
            .get("/protected")
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(401);
    });

    it("rejects tokens signed with another secret", async () => {
        const token = signToken(
            userId,
            "b".repeat(64)
        );

        const response = await request(app)
            .get("/protected")
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(401);
    });

    it("rejects tokens with an incorrect audience", async () => {
        const token = jwt.sign({}, secret, {
            algorithm: "HS256",
            subject: String(userId),
            issuer: "eventra-api",
            audience: "another-api",
            expiresIn: "30m"
        });

        const response = await request(app)
            .get("/protected")
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(401);
    });

    it("rejects tokens belonging to deleted users", async () => {
        const result = await testPool.query(
            `INSERT INTO users
             (name, email, password_hash)
             VALUES ($1, $2, $3)
             RETURNING id`,
            ["Temporary", "guard-temp@example.com", "hash"]
        );

        const id = result.rows[0].id;

        const token = signToken(id, secret);

        await testPool.query(
            "DELETE FROM users WHERE id = $1",
            [id]
        );

        const response = await request(app)
            .get("/protected")
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(401);
    });
});

describe("Administrator authorization", () => {
    it("rejects anonymous requests", async () => {
        const response = await request(app)
            .get("/admin");

        expect(response.status).toBe(401);
    });

    it("rejects authenticated regular users", async () => {
        const response = await request(app)
            .get("/admin")
            .set(
                "Authorization",
                `Bearer ${signToken(userId, secret)}`
            );

        expect(response.status).toBe(403);
    });

    it("allows authenticated administrators", async () => {
        const response = await request(app)
            .get("/admin")
            .set(
                "Authorization",
                `Bearer ${signToken(adminId, secret)}`
            );

        expect(response.status).toBe(200);
    });

    it("enforces role changes after token issuance", async () => {
        const token = signToken(adminId, secret);

        await testPool.query(
            "UPDATE users SET role = 'user' WHERE id = $1",
            [adminId]
        );

        try {
            const response = await request(app)
                .get("/admin")
                .set("Authorization", `Bearer ${token}`);

            expect(response.status).toBe(403);
        } finally {
            await testPool.query(
                "UPDATE users SET role = 'admin' WHERE id = $1",
                [adminId]
            );
        }
    });
});
