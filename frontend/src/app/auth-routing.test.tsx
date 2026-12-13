import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi
} from "vitest";

import {
    render,
    screen
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";

import { AuthProvider } from "../features/auth/AuthProvider";
import { AppRoutes } from "./AppRoutes";

import {
    beginLogin,
    completeLogin,
    logout
} from "../features/auth/session";

import { authApi, eventsApi } from "../lib/api";

function loginResponse(
    role: "user" | "admin" = "user"
) {
    return {
        token: `header.${btoa(JSON.stringify({
            exp: Math.floor(Date.now() / 1000) + 1800
        }))}.signature`,

        user: {
            id: 1,
            name: "Test User",
            email: "test@example.com",
            role
        }
    };
}

function renderPage(path: string) {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <AuthProvider>
                <AppRoutes />
            </AuthProvider>
        </MemoryRouter>
    );
}

function establish(role: "user" | "admin") {
    completeLogin(beginLogin(), loginResponse(role));
}

beforeEach(() => {
    logout();

    vi.spyOn(eventsApi, "list")
        .mockResolvedValue([]);
});

afterEach(() => {
    vi.restoreAllMocks();
    logout();
});

describe("Authentication and routing", () => {
    it("redirects anonymous visitors to login", async () => {
        renderPage("/my-bookings");

        expect(
            await screen.findByRole("heading", {
                name: "Welcome back"
            })
        ).toBeInTheDocument();
    });

    it("denies regular users access to admin pages", () => {
        establish("user");

        renderPage("/admin");

        expect(
            screen.getByRole("heading", {
                name: "Access denied"
            })
        ).toBeInTheDocument();

        expect(
            screen.queryByRole("link", {
                name: "Admin"
            })
        ).not.toBeInTheDocument();
    });

    it("allows administrators to manage events", () => {
        establish("admin");

        renderPage("/admin");

        expect(
            screen.getByRole("heading", {
                name: "Event management"
            })
        ).toBeInTheDocument();

        expect(
            screen.getByRole("link", {
                name: "Admin"
            })
        ).toBeInTheDocument();
    });

    it("logs in and navigates to event discovery", async () => {
        vi.spyOn(authApi, "login")
            .mockResolvedValue(loginResponse());

        const user = userEvent.setup();

        renderPage("/login");

        await user.type(
            screen.getByLabelText("Email address"),
            "test@example.com"
        );

        await user.type(
            screen.getByLabelText("Password", {
                exact: true
            }),
            "secure test password"
        );

        await user.click(
            screen.getByRole("button", {
                name: "Sign in"
            })
        );

        expect(
            await screen.findByRole("heading", {
                name: "Upcoming events"
            })
        ).toBeInTheDocument();
    });

    it("shows invalid credentials without redirecting", async () => {
        vi.spyOn(authApi, "login")
            .mockRejectedValue({
                isAxiosError: true,
                response: {
                    status: 401,
                    data: {
                        error: {
                            code: "INVALID_CREDENTIALS",
                            message: "Invalid email or password."
                        }
                    }
                }
            });

        const user = userEvent.setup();

        renderPage("/login");

        await user.type(
            screen.getByLabelText("Email address"),
            "test@example.com"
        );

        await user.type(
            screen.getByLabelText("Password", {
                exact: true
            }),
            "incorrect password"
        );

        await user.click(
            screen.getByRole("button", {
                name: "Sign in"
            })
        );

        expect(
            await screen.findByRole("alert")
        ).toHaveTextContent("Invalid email or password.");

        expect(
            screen.getByRole("heading", {
                name: "Welcome back"
            })
        ).toBeInTheDocument();
    });

    it("registers a regular account and returns to login", async () => {
        const register = vi.spyOn(authApi, "register")
            .mockResolvedValue(loginResponse().user);

        const user = userEvent.setup();

        renderPage("/register");

        await user.type(
            screen.getByLabelText("Full name"),
            "Test User"
        );

        await user.type(
            screen.getByLabelText("Email address"),
            "test@example.com"
        );

        await user.type(
            screen.getByLabelText("Password", {
                exact: true
            }),
            "secure test password"
        );

        await user.click(
            screen.getByRole("button", {
                name: "Create account"
            })
        );

        expect(register).toHaveBeenCalledWith({
            name: "Test User",
            email: "test@example.com",
            password: "secure test password"
        });

        expect(
            await screen.findByRole("heading", {
                name: "Welcome back"
            })
        ).toBeInTheDocument();
    });

    it("logs out and removes access to protected pages", async () => {
        establish("user");

        const user = userEvent.setup();

        renderPage("/");

        await user.click(
            screen.getByRole("button", {
                name: "Log out"
            })
        );

        expect(
            await screen.findByRole("heading", {
                name: "Welcome back"
            })
        ).toBeInTheDocument();

        expect(
            screen.queryByRole("link", {
                name: "My bookings"
            })
        ).not.toBeInTheDocument();
    });
});
