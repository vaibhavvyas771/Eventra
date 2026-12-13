import {
    Routes,
    Route,
    Link
} from "react-router";

import { AuthPage } from "../features/auth/AuthPage";

import {
    ProtectedRoute,
    AdminRoute
} from "./ProtectedRoute";

import { AppLayout } from "../components/layout/AppLayout";

import { EventsPage } from "../features/events/EventsPage";
import { BookingsPage } from "../features/bookings/BookingsPage";
import { AdminPage } from "../features/admin/AdminPage";

export function AppRoutes() {
    return (
        <Routes>
            <Route
                path="/login"
                element={
                    <AuthPage
                        key="login"
                        mode="login"
                    />
                }
            />

            <Route
                path="/register"
                element={
                    <AuthPage
                        key="register"
                        mode="register"
                    />
                }
            />

            <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                    <Route
                        index
                        element={<EventsPage />}
                    />

                    <Route
                        path="my-bookings"
                        element={<BookingsPage />}
                    />

                    <Route element={<AdminRoute />}>
                        <Route
                            path="admin"
                            element={<AdminPage />}
                        />
                    </Route>
                </Route>
            </Route>

            <Route
                path="*"
                element={
                    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6">
                        <h1 className="text-4xl font-bold">
                            Page not found
                        </h1>

                        <p className="text-slate-500">
                            The requested page does not exist.
                        </p>

                        <Link
                            to="/"
                            className="font-medium text-brand-600 hover:underline"
                        >
                            Return to Eventra
                        </Link>
                    </main>
                }
            />
        </Routes>
    );
}
