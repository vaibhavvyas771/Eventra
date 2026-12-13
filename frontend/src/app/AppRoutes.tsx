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

function FeaturePage({
    title,
    description
}: {
    title: string;
    description: string;
}) {
    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-8">
            <h1 className="text-3xl font-bold tracking-tight">
                {title}
            </h1>

            <p className="mt-3 text-slate-500">
                {description}
            </p>
        </section>
    );
}

export function AppRoutes() {
    return (
        <Routes>
            <Route
                path="/login"
                element={<AuthPage key="login" mode="login" />}
            />

            <Route
                path="/register"
                element={<AuthPage key="register" mode="register" />}
            />

            <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                    <Route
                        index
                        element={
                            <FeaturePage
                                title="Upcoming events"
                                description="Event discovery will appear here."
                            />
                        }
                    />

                    <Route
                        path="my-bookings"
                        element={
                            <FeaturePage
                                title="My bookings"
                                description="Your booking history will appear here."
                            />
                        }
                    />

                    <Route element={<AdminRoute />}>
                        <Route
                            path="admin"
                            element={
                                <FeaturePage
                                    title="Event management"
                                    description="Manage events and seat inventory."
                                />
                            }
                        />
                    </Route>
                </Route>
            </Route>

            <Route
                path="*"
                element={
                    <main className="flex min-h-screen flex-col items-center justify-center gap-4">
                        <h1 className="text-4xl font-bold">
                            Page not found
                        </h1>

                        <Link
                            to="/"
                            className="text-brand-600 hover:underline"
                        >
                            Return to Eventra
                        </Link>
                    </main>
                }
            />
        </Routes>
    );
}
