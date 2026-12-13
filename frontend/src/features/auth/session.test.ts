import {
    beforeEach,
    describe,
    expect,
    it
} from "vitest";

import {
    beginLogin,
    completeLogin,
    getSession,
    logout,
    expireSession,
    getValidSession
} from "./session";

function response(
    role: "user" | "admin" = "user",
    expiresAt = Math.floor(Date.now() / 1000) + 1800
) {
    const payload = btoa(JSON.stringify({
        exp: expiresAt
    }));

    return {
        token: `header.${payload}.signature`,
        user: {
            id: 1,
            name: "Test User",
            email: "user@example.com",
            role
        }
    };
}

beforeEach(() => {
    logout();
});

describe("Authentication session", () => {
    it("establishes an in-memory session", () => {
        const generation = beginLogin();

        expect(
            completeLogin(generation, response())
        ).toBe(true);

        expect(getSession()?.user.id).toBe(1);
    });

    it("preserves administrator identity", () => {
        completeLogin(beginLogin(), response("admin"));

        expect(getSession()?.user.role).toBe("admin");
    });

    it("clears the session on logout", () => {
        completeLogin(beginLogin(), response());

        logout();

        expect(getSession()).toBeNull();
    });

    it("rejects a delayed login after logout", () => {
        const generation = beginLogin();

        logout();

        expect(
            completeLogin(generation, response())
        ).toBe(false);

        expect(getSession()).toBeNull();
    });

    it("ignores an older competing login response", () => {
        const first = beginLogin();
        const second = beginLogin();

        completeLogin(second, response("admin"));

        expect(
            completeLogin(first, response("user"))
        ).toBe(false);

        expect(getSession()?.user.role).toBe("admin");
    });

    it("ignores expiration from an older session", () => {
        const first = beginLogin();

        completeLogin(first, response());

        const second = beginLogin();

        completeLogin(second, response("admin"));

        expireSession(first);

        expect(getSession()?.generation).toBe(second);
    });

    it("invalidates the matching session", () => {
        const generation = beginLogin();

        completeLogin(generation, response());

        expireSession(generation);

        expect(getSession()).toBeNull();
    });

    it("rejects an already expired token", () => {
        const expired = Math.floor(Date.now() / 1000) - 1;

        expect(() =>
            completeLogin(
                beginLogin(),
                response("user", expired)
            )
        ).toThrow();

        expect(getSession()).toBeNull();
    });

    it("checks expiration before protected requests", () => {
        completeLogin(beginLogin(), response());

        const expiresAt = getSession()!.expiresAt;

        expect(getValidSession(expiresAt)).toBeNull();

        expect(getSession()).toBeNull();
    });
});
