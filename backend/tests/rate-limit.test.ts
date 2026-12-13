import {
    afterAll,
    describe,
    expect,
    it
} from "vitest";

import request from "supertest";

import { createApp } from "../src/app.js";
import { testPool } from "./helpers/database.js";

const secret = "a".repeat(64);

afterAll(async () => {
    await testPool.end();
});

describe("Authentication rate limiting", () => {
    it("limits repeated login attempts", async () => {
        const app = createApp(testPool, secret);

        for (let i = 0; i < 10; i++) {
            const response = await request(app)
                .post("/api/auth/login")
                .send({
                    email: "rate-limit@example.com",
                    password: "incorrect password"
                });

            expect(response.status).toBe(401);
        }

        const blocked = await request(app)
            .post("/api/auth/login")
            .send({
                email: "rate-limit@example.com",
                password: "incorrect password"
            });

        expect(blocked.status).toBe(429);

        expect(blocked.body.error.code)
            .toBe("RATE_LIMIT_EXCEEDED");

        expect(blocked.headers["retry-after"])
            .toBeDefined();
    });

    it("limits repeated registration requests", async () => {
        const app = createApp(testPool, secret);

        for (let i = 0; i < 5; i++) {
            const response = await request(app)
                .post("/api/auth/register")
                .send({});

            expect(response.status).toBe(400);
        }

        const blocked = await request(app)
            .post("/api/auth/register")
            .send({});

        expect(blocked.status).toBe(429);
    });

    it("does not let registration exhaust the login limit", async () => {
        const app = createApp(testPool, secret);

        for (let i = 0; i < 6; i++) {
            await request(app)
                .post("/api/auth/register")
                .send({});
        }

        const login = await request(app)
            .post("/api/auth/login")
            .send({});

        expect(login.status).toBe(400);
    });

    it("keeps the health endpoint accessible", async () => {
        const app = createApp(testPool, secret);

        for (let i = 0; i < 11; i++) {
            await request(app)
                .post("/api/auth/login")
                .send({});
        }

        const health = await request(app)
            .get("/api/health");

        expect(health.status).toBe(200);
    });
});
