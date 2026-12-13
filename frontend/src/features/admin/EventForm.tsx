import {
    useState,
    type FormEvent
} from "react";

import type {
    Event,
    EventMetadata
} from "../../types/api";

import {
    MAX_INTEGER,
    parsePriceMinor
} from "../../lib/validation";

const inputClass =
    "w-full rounded-xl border border-slate-200 " +
    "bg-white px-4 py-3 text-sm";

function toLocalDateTime(timestamp: string): string {
    const date = new Date(timestamp);

    return new Date(
        date.getTime() - date.getTimezoneOffset() * 60000
    ).toISOString().slice(0, 16);
}

function priceInput(minor: number): string {
    const whole = Math.floor(minor / 100);
    const fraction = String(minor % 100).padStart(2, "0");

    return `${whole}.${fraction}`;
}

export function EventForm({
    event,
    pending,
    onSave,
    onClose
}: {
    event?: Event;
    pending: boolean;
    onSave: (
        metadata: EventMetadata,
        totalSeats?: number
    ) => void;
    onClose: () => void;
}) {
    const originalLocalDate = event
        ? toLocalDateTime(event.startsAt)
        : "";

    const [form, setForm] = useState({
        eventCode: event?.eventCode ?? "",
        name: event?.name ?? "",
        venue: event?.venue ?? "",
        category: event?.category ?? "",
        startsAt: originalLocalDate,
        price: event
            ? priceInput(event.ticketPriceMinor)
            : "",
        capacity: event
            ? String(event.totalSeats)
            : ""
    });

    const [error, setError] = useState("");

    function update(
        field: keyof typeof form,
        value: string
    ) {
        setForm(previous => ({
            ...previous,
            [field]: value
        }));
    }

    function submit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();

        if (pending) {
            return;
        }

        setError("");

        try {
            const eventCode =
                form.eventCode.trim().toUpperCase();

            if (!/^[A-Z0-9_-]{1,64}$/.test(eventCode)) {
                throw new Error(
                    "Use letters, numbers, hyphens or underscores for the event code."
                );
            }

            if (
                !form.name.trim() ||
                !form.venue.trim() ||
                !form.category.trim()
            ) {
                throw new Error(
                    "Name, venue and category are required."
                );
            }

            const date = new Date(form.startsAt);

            if (Number.isNaN(date.getTime())) {
                throw new Error("Enter a valid start date.");
            }

            const scheduleUnchanged =
                event &&
                form.startsAt === originalLocalDate;

            if (
                !scheduleUnchanged &&
                date.getTime() <= Date.now()
            ) {
                throw new Error(
                    "The event start time must be in the future."
                );
            }

            const metadata: EventMetadata = {
                eventCode,
                name: form.name.trim(),
                venue: form.venue.trim(),
                category: form.category.trim().toLowerCase(),

                startsAt: scheduleUnchanged
                    ? event.startsAt
                    : date.toISOString(),

                ticketPriceMinor:
                    parsePriceMinor(form.price)
            };

            if (event) {
                onSave(metadata);
                return;
            }

            if (
                !/^\d{1,10}$/.test(form.capacity) ||
                Number(form.capacity) > MAX_INTEGER
            ) {
                throw new Error(
                    "Initial capacity must be a valid non-negative integer."
                );
            }

            onSave(metadata, Number(form.capacity));
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "Invalid event information."
            );
        }
    }

    return (
        <section className="mt-6 rounded-2xl border border-brand-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 className="text-xl font-bold">
                {event ? "Edit event" : "Create a new event"}
            </h2>

            <p className="mt-2 text-sm text-slate-500">
                {event
                    ? "Update event details without changing seat inventory."
                    : "Enter the details of your upcoming event."}
            </p>

            <form onSubmit={submit} className="mt-6">
                <fieldset
                    disabled={pending}
                    className="grid min-w-0 gap-4 sm:grid-cols-2"
                >
                    {([
                        ["eventCode", "Event code", 64],
                        ["name", "Event name", 200],
                        ["venue", "Venue", 200],
                        ["category", "Category", 64]
                    ] as const).map(([field, label, maxLength]) => (
                        <div key={field}>
                            <label
                                htmlFor={`event-${field}`}
                                className="mb-2 block text-sm font-medium"
                            >
                                {label}
                            </label>

                            <input
                                id={`event-${field}`}
                                required
                                maxLength={maxLength}
                                value={form[field]}
                                onChange={e =>
                                    update(field, e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                    ))}

                    <div>
                        <label
                            htmlFor="event-start"
                            className="mb-2 block text-sm font-medium"
                        >
                            Start date and time
                        </label>

                        <input
                            id="event-start"
                            type="datetime-local"
                            required
                            value={form.startsAt}
                            onChange={e =>
                                update("startsAt", e.target.value)
                            }
                            className={inputClass}
                        />

                        <p className="mt-1 text-xs text-slate-500">
                            Uses your local timezone.
                        </p>
                    </div>

                    <div>
                        <label
                            htmlFor="event-price"
                            className="mb-2 block text-sm font-medium"
                        >
                            Ticket price (₹)
                        </label>

                        <input
                            id="event-price"
                            required
                            inputMode="decimal"
                            value={form.price}
                            onChange={e =>
                                update("price", e.target.value)
                            }
                            className={inputClass}
                        />
                    </div>

                    {!event && (
                        <div>
                            <label
                                htmlFor="event-capacity"
                                className="mb-2 block text-sm font-medium"
                            >
                                Initial capacity
                            </label>

                            <input
                                id="event-capacity"
                                required
                                inputMode="numeric"
                                value={form.capacity}
                                onChange={e =>
                                    update("capacity", e.target.value)
                                }
                                className={inputClass}
                            />
                        </div>
                    )}
                </fieldset>

                {error && (
                    <p role="alert" className="mt-4 text-sm text-red-700">
                        {error}
                    </p>
                )}

                <div className="mt-6 flex flex-wrap justify-end gap-3">
                    <button
                        type="button"
                        disabled={pending}
                        onClick={onClose}
                        className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-medium disabled:opacity-50"
                    >
                        Close
                    </button>

                    <button
                        type="submit"
                        disabled={pending}
                        className="rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                    >
                        {pending ? "Saving…" : "Save event"}
                    </button>
                </div>
            </form>
        </section>
    );
}
