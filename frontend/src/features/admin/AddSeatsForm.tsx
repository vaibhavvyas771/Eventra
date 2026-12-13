import {
    useState,
    type FormEvent
} from "react";

import type { Event } from "../../types/api";

import {
    MAX_INTEGER,
    parseQuantity
} from "../../lib/validation";

export function AddSeatsForm({
    event,
    pending,
    onSave,
    onClose
}: {
    event: Event;
    pending: boolean;
    onSave: (seats: number) => void;
    onClose: () => void;
}) {
    const [seats, setSeats] = useState("");
    const [error, setError] = useState("");

    const remaining = MAX_INTEGER - event.totalSeats;

    function submit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();

        if (pending) {
            return;
        }

        try {
            const quantity = parseQuantity(
                seats,
                remaining
            );

            setError("");
            onSave(quantity);
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "Invalid seat quantity."
            );
        }
    }

    return (
        <section className="mt-6 rounded-2xl border border-brand-200 bg-white p-6">
            <h2 className="text-xl font-bold">
                Add seats
            </h2>

            <p className="mt-2 font-medium">
                {event.name}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
                <div>
                    <p className="text-xs text-slate-500">
                        Current capacity
                    </p>

                    <p className="text-xl font-bold">
                        {event.totalSeats}
                    </p>
                </div>

                <div>
                    <p className="text-xs text-slate-500">
                        Available
                    </p>

                    <p className="text-xl font-bold text-emerald-700">
                        {event.seatsAvailable}
                    </p>
                </div>
            </div>

            <form onSubmit={submit} className="mt-5">
                <label
                    htmlFor="additional-seats"
                    className="block text-sm font-medium"
                >
                    Additional seats
                </label>

                <input
                    id="additional-seats"
                    value={seats}
                    inputMode="numeric"
                    required
                    disabled={pending}
                    onChange={e => setSeats(e.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"
                />

                <p className="mt-2 text-xs text-slate-500">
                    Both total capacity and available seats will increase.
                </p>

                {error && (
                    <p role="alert" className="mt-3 text-sm text-red-700">
                        {error}
                    </p>
                )}

                <div className="mt-5 flex flex-wrap justify-end gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={pending}
                        className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-medium"
                    >
                        Close
                    </button>

                    <button
                        type="submit"
                        disabled={pending || remaining === 0}
                        className="rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
                    >
                        {pending
                            ? "Adding seats…"
                            : "Confirm seat addition"}
                    </button>
                </div>
            </form>
        </section>
    );
}
