
import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";

describe("Health API", () => {
    it("returns 200 and confirms the application is running", async () => {
        const response = await request(createApp())
            .get("/api/health");

        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            status: "ok"
        });
    });
});
