import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi
} from "vitest";

import {
    protectedHttp,
    protectedRequest
} from "./api";

import {
    beginLogin,
    completeLogin,
    getSession,
    logout
} from "../features/auth/session";

function establishSession() {
    const attempt = beginLogin();

    completeLogin(attempt, {
        token: `header.${btoa(JSON.stringify({
            exp: Math.floor(Date.now() / 1000) + 1800
        }))}.signature`,

        user: {
            id: 1,
            name: "Test User",
            email: "user@example.com",
            role: "user"
        }
    });

    return attempt;
}

function httpError(status: number) {
    return {
        isAxiosError: true,
        response: { status }
    };
}

beforeEach(logout);

afterEach(() => {
    vi.restoreAllMocks();
    logout();
});

describe("Protected API requests", () => {
    it("attaches the current bearer token", async () => {
        establishSession();

        const send = vi.spyOn(protectedHttp, "request")
            .mockResolvedValue({ data: [] });

        await protectedRequest({
            method: "GET",
            url: "/events"
        });

        expect(send).toHaveBeenCalledWith(
            expect.objectContaining({
                headers: expect.objectContaining({
                    Authorization:
                        `Bearer ${getSession()!.accessToken}`
                })
            })
        );
    });

    it("does not send an anonymous protected request", async () => {
        const send = vi.spyOn(protectedHttp, "request");

        await expect(
            protectedRequest({ url: "/events" })
        ).rejects.toThrow();

        expect(send).not.toHaveBeenCalled();
    });

    it("clears the matching session on 401", async () => {
        establishSession();

        vi.spyOn(protectedHttp, "request")
            .mockRejectedValue(httpError(401));

        await expect(
            protectedRequest({ url: "/events" })
        ).rejects.toBeDefined();

        expect(getSession()).toBeNull();
    });

    it("retains authentication on 403", async () => {
        const attempt = establishSession();

        vi.spyOn(protectedHttp, "request")
            .mockRejectedValue(httpError(403));

        await expect(
            protectedRequest({ url: "/events" })
        ).rejects.toBeDefined();

        expect(getSession()?.generation).toBe(attempt);
    });

    it("does not let an old 401 invalidate a new session", async () => {
        establishSession();

        let rejectRequest!: (error: unknown) => void;

        vi.spyOn(protectedHttp, "request")
            .mockImplementation(() =>
                new Promise((_, reject) => {
                    rejectRequest = reject;
                })
            );

        const pending = protectedRequest({
            url: "/events"
        }).catch(error => error);

        logout();

        const newAttempt = establishSession();

        rejectRequest(httpError(401));

        await pending;

        expect(getSession()?.generation)
            .toBe(newAttempt);
    });
});
