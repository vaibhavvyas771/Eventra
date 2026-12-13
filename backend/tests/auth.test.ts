import {
    afterAll,
    beforeEach,
    describe,
    expect,
    it
} from "vitest";

import request from "supertest";
import argon2 from "argon2";
import jwt from "jsonwebtoken";

import { createApp } from "../src/app.js";
import { testPool } from "./helpers/database.js";

const secret = "a".repeat(64);

const credentials = {
    name: "Test User",
    email: "auth-test@example.com",
    password: "A secure test password"
};

let app: ReturnType<typeof createApp>;

async function cleanup() {
    await testPool.query(
        "DELETE FROM users WHERE email = $1",
        [credentials.email]
    );
}

beforeEach(async () => {
    app = createApp(testPool, secret);

    await testPool.query(
        "DELETE FROM users WHERE email = $1",
        [credentials.email]
    );
});

afterAll(async () => {
    try {
        await cleanup();
    } finally {
        await testPool.end();
    }
});

async function register() {
    return request(app)
        .post("/api/auth/register")
        .send(credentials);
}

describe("Registration", () => {
    it("registers a regular user", async () => {
        const response = await register();

        expect(response.status).toBe(201);
        expect(response.body.user).toMatchObject({
            name: credentials.name,
            email: credentials.email,
            role: "user"
        });

        expect(response.body.user.password_hash)
            .toBeUndefined();

        expect(response.body.user.password)
            .toBeUndefined();
    });

    it("stores an Argon2id password hash", async () => {
        expect((await register()).status).toBe(201);

        const result = await testPool.query(
            "SELECT password_hash FROM users WHERE email = $1",
            [credentials.email]
        );

        const hash = result.rows[0].password_hash;

        expect(hash).not.toBe(credentials.password);
        expect(hash).toMatch(/^\$argon2id\$/);

        expect(
            await argon2.verify(hash, credentials.password)
        ).toBe(true);
    });

    it("rejects duplicate normalized emails", async () => {
        expect((await register()).status).toBe(201);

        const response = await request(app)
            .post("/api/auth/register")
            .send({
                ...credentials,
                email: " AUTH-TEST@EXAMPLE.COM "
            });

        expect(response.status).toBe(409);

        const result = await testPool.query(
            "SELECT id FROM users WHERE email = $1",
            [credentials.email]
        );

        expect(result.rowCount).toBe(1);
    });

    it("prevents concurrent duplicate registration", async () => {
        const responses = await Promise.all([
            register(),
            register()
        ]);

        expect(
            responses.map(response => response.status).sort()
        ).toEqual([201, 409]);

        const result = await testPool.query(
            "SELECT id FROM users WHERE email = $1",
            [credentials.email]
        );

        expect(result.rowCount).toBe(1);
    });

    it.each([
        { email: "invalid-email" },
        { password: "short" },
        { password: "a".repeat(129) },
        { name: "" },
        { password: 12345 },
        { role: "admin" },
        { id: 100 },
        { password_hash: "injected-hash" }
    ])("rejects invalid registration: %j", async invalid => {
        const response = await request(app)
            .post("/api/auth/register")
            .send({ ...credentials, ...invalid });

        expect(response.status).toBe(400);

        const result = await testPool.query(
            "SELECT id FROM users WHERE email = $1",
            [credentials.email]
        );

        expect(result.rowCount).toBe(0);
    });
});

describe("Login", () => {
    it("returns a signed JWT with a 30-minute lifetime", async () => {
        expect((await register()).status).toBe(201);

        const response = await request(app)
            .post("/api/auth/login")
            .send({
                email: credentials.email,
                password: credentials.password
            });

        expect(response.status).toBe(200);

        const decoded = jwt.verify(
            response.body.token,
            secret,
            {
                algorithms: ["HS256"],
                issuer: "eventra-api",
                audience: "eventra-api"
            }
        );

        expect(decoded).toMatchObject({
            sub: String(response.body.user.id),
            iss: "eventra-api",
            aud: "eventra-api"
        });

        if (typeof decoded === "string") {
            throw new Error("Expected JWT object");
        }

        expect(decoded.exp).toBeDefined();
        expect(decoded.iat).toBeDefined();
        expect(decoded.exp! - decoded.iat!).toBe(1800);

        expect(response.body.user.password_hash)
            .toBeUndefined();
    });

    it("normalizes email during login", async () => {
        expect((await register()).status).toBe(201);

        const response = await request(app)
            .post("/api/auth/login")
            .send({
                email: " AUTH-TEST@EXAMPLE.COM ",
                password: credentials.password
            });

        expect(response.status).toBe(200);
    });

    it("returns identical errors for unknown accounts and wrong passwords", async () => {
        expect((await register()).status).toBe(201);

        const wrong = await request(app)
            .post("/api/auth/login")
            .send({
                email: credentials.email,
                password: "incorrect password"
            });

        const unknown = await request(app)
            .post("/api/auth/login")
            .send({
                email: "unknown-auth@example.com",
                password: "incorrect password"
            });

        expect(wrong.status).toBe(401);
        expect(unknown.status).toBe(401);
        expect(wrong.body).toEqual(unknown.body);
        expect(wrong.body.token).toBeUndefined();
    });

    it("rejects malformed credentials", async () => {
        const response = await request(app)
            .post("/api/auth/login")
            .send({ email: credentials.email });

        expect(response.status).toBe(400);
    });
});
