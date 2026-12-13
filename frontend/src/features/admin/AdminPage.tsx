import {
    useEffect,
    useRef,
    useState
} from "react";

import {
    Plus,
    Pencil,
    Trash2,
    CalendarDays,
    Users,
    Ticket,
    LoaderCircle,
    MapPin
} from "lucide-react";

import type {
    Event,
    EventMetadata
} from "../../types/api";

import {
    eventsApi,
    getApiError,
    isUnknownMutationOutcome
} from "../../lib/api";

import { formatMoneyMinor } from "../../lib/money";
import { formatEventDate } from "../../lib/format";

import { EventForm } from "./EventForm";
import { AddSeatsForm } from "./AddSeatsForm";

type Editor =
    | { type: "create" }
    | { type: "edit"; event: Event }
    | { type: "seats"; event: Event }
    | null;

type EventResult =
    | {
        version: number;
        status: "success";
        events: Event[];
    }
    | {
        version: number;
        status: "error";
        message: string;
    };

export function AdminPage() {
    const [version, setVersion] = useState(0);

    const [result, setResult] =
        useState<EventResult | null>(null);

    const [editor, setEditor] =
        useState<Editor>(null);

    const [pending, setPending] = useState(false);

    const [notice, setNotice] = useState<{
        type: "success" | "error";
        message: string;
    } | null>(null);

    const inFlight = useRef(false);

    const current =
        result?.version === version ? result : null;

    const events =
        current?.status === "success"
            ? current.events
            : [];

    useEffect(() => {
        const controller = new AbortController();
        let active = true;

        eventsApi.list(controller.signal)
            .then(events => {
                if (active) {
                    setResult({
                        version,
                        status: "success",
                        events
                    });
                }
            })
            .catch(error => {
                if (active && !controller.signal.aborted) {
                    setResult({
                        version,
                        status: "error",
                        message: getApiError(error)
                    });
                }
            });

        return () => {
            active = false;
            controller.abort();
        };
    }, [version]);

    function refresh() {
        setVersion(value => value + 1);
    }

    function openEditor(next: Editor) {
        if (inFlight.current) {
            return;
        }

        setNotice(null);
        setEditor(next);
    }

    async function mutate(
        operation: () => Promise<unknown>,
        successMessage: string
    ) {
        if (inFlight.current) {
            return;
        }

        inFlight.current = true;
        setPending(true);
        setNotice(null);

        try {
            await operation();

            setNotice({
                type: "success",
                message: successMessage
            });

            setEditor(null);
        } catch (error) {
            const unknown =
                isUnknownMutationOutcome(error);

            setNotice({
                type: "error",
                message: unknown
                    ? "The operation's outcome could not be confirmed. Review the refreshed events before retrying."
                    : getApiError(error)
            });

            if (unknown) {
                setEditor(null);
            }
        } finally {
            inFlight.current = false;
            setPending(false);
            refresh();
        }
    }

    function saveEvent(
        metadata: EventMetadata,
        totalSeats?: number
    ) {
        if (editor?.type === "create") {
            if (totalSeats === undefined) {
                return;
            }

            void mutate(
                () => eventsApi.create({
                    ...metadata,
                    totalSeats
                }),
                "Event created successfully."
            );
        }

        if (editor?.type === "edit") {
            const id = editor.event.id;

            void mutate(
                () => eventsApi.update(id, metadata),
                "Event updated successfully."
            );
        }
    }

    function saveSeats(seats: number) {
        if (editor?.type !== "seats") {
            return;
        }

        const id = editor.event.id;

        void mutate(
            () => eventsApi.addSeats(id, seats),
            "Seats added successfully."
        );
    }

    function deleteEvent(event: Event) {
        if (inFlight.current) {
            return;
        }

        if (!window.confirm(
            `Delete ${event.name}? Historical bookings will be preserved.`
        )) {
            return;
        }

        void mutate(
            () => eventsApi.remove(event.id),
            "Event deleted successfully."
        );
    }

    const totalCapacity = events.reduce(
        (total, event) =>
            total + BigInt(event.totalSeats),
        0n
    );

    const totalAvailable = events.reduce(
        (total, event) =>
            total + BigInt(event.seatsAvailable),
        0n
    );

    const stats = [
        {
            label: "Upcoming events",
            value: events.length.toLocaleString("en-IN"),
            Icon: CalendarDays
        },
        {
            label: "Total capacity",
            value: totalCapacity.toLocaleString("en-IN"),
            Icon: Users
        },
        {
            label: "Available seats",
            value: totalAvailable.toLocaleString("en-IN"),
            Icon: Ticket
        }
    ];

    return (
        <section>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-widest text-brand-700">
                        ADMIN WORKSPACE
                    </p>

                    <h1 className="mt-2 text-3xl font-bold tracking-tight">
                        Event management
                    </h1>

                    <p className="mt-2 text-sm text-slate-500">
                        Manage upcoming events and ticket inventory.
                    </p>
                </div>

                <button
                    type="button"
                    disabled={pending}
                    onClick={() => openEditor({
                        type: "create"
                    })}
                    className="flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                >
                    <Plus size={18} />
                    Create event
                </button>
            </div>

            {notice && (
                <p
                    role={notice.type === "error" ? "alert" : "status"}
                    className={`mt-5 rounded-xl border p-4 text-sm ${
                        notice.type === "success"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-red-200 bg-red-50 text-red-800"
                    }`}
                >
                    {notice.message}
                </p>
            )}

            {editor?.type === "create" && (
                <EventForm
                    key="create"
                    pending={pending}
                    onSave={saveEvent}
                    onClose={() => setEditor(null)}
                />
            )}

            {editor?.type === "edit" && (
                <EventForm
                    key={`edit-${editor.event.id}`}
                    event={editor.event}
                    pending={pending}
                    onSave={saveEvent}
                    onClose={() => setEditor(null)}
                />
            )}

            {editor?.type === "seats" && (
                <AddSeatsForm
                    key={`seats-${editor.event.id}`}
                    event={editor.event}
                    pending={pending}
                    onSave={saveSeats}
                    onClose={() => setEditor(null)}
                />
            )}

            {!current && (
                <div role="status" className="flex items-center justify-center gap-3 py-16 text-slate-500">
                    <LoaderCircle
                        size={22}
                        className="animate-spin"
                    />
                    Loading events…
                </div>
            )}

            {current?.status === "error" && (
                <div className="mt-6 rounded-2xl border bg-white p-8 text-center">
                    <p role="alert" className="text-red-700">
                        {current.message}
                    </p>

                    <button
                        type="button"
                        onClick={refresh}
                        className="mt-4 rounded-xl bg-brand-600 px-5 py-2.5 text-white"
                    >
                        Retry
                    </button>
                </div>
            )}

            {current?.status === "success" && (
                <>
                    <div className="my-7 grid gap-4 sm:grid-cols-3">
                        {stats.map(({ label, value, Icon }) => (
                            <div
                                key={label}
                                className="rounded-2xl border border-slate-200 bg-white p-5"
                            >
                                <div className="flex items-center justify-between gap-3">
                                    <p className="text-sm text-slate-500">
                                        {label}
                                    </p>

                                    <Icon
                                        size={22}
                                        className="shrink-0 text-brand-600"
                                    />
                                </div>

                                <p className="mt-3 break-all text-3xl font-bold">
                                    {value}
                                </p>
                            </div>
                        ))}
                    </div>

                    {events.length === 0 && (
                        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                            <h2 className="text-xl font-semibold">
                                No upcoming events
                            </h2>

                            <p className="mt-2 text-sm text-slate-500">
                                Create an event to get started.
                            </p>
                        </div>
                    )}

                    <div className="space-y-4">
                        {events.map(event => {
                            const percentage =
                                event.totalSeats === 0
                                    ? 0
                                    : event.seatsAvailable /
                                        event.totalSeats * 100;

                            return (
                                <article
                                    key={event.id}
                                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-4">
                                        <div className="min-w-0">
                                            <p className="text-xs font-semibold text-brand-700">
                                                {event.eventCode}
                                            </p>

                                            <h2 className="mt-1 break-words text-xl font-bold">
                                                {event.name}
                                            </h2>

                                            <p className="mt-2 flex items-start gap-2 text-sm text-slate-500">
                                                <MapPin size={16} className="shrink-0" />
                                                {event.venue}
                                            </p>

                                            <p className="mt-2 text-sm text-slate-500">
                                                {formatEventDate(event.startsAt)}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-xs capitalize text-slate-500">
                                                {event.category}
                                            </p>

                                            <p className="mt-1 font-bold">
                                                {formatMoneyMinor(
                                                    event.ticketPriceMinor
                                                )}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="mt-5">
                                        <div className="flex items-center justify-between gap-3 text-xs">
                                            <span className="font-medium text-slate-600">
                                                Seat availability
                                            </span>

                                            <span className="font-semibold">
                                                {event.seatsAvailable} / {event.totalSeats} seats
                                            </span>
                                        </div>

                                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                                            <div
                                                className="h-full rounded-full bg-brand-600"
                                                style={{
                                                    width: `${percentage}%`
                                                }}
                                            />
                                        </div>
                                    </div>

                                    <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
                                        <button
                                            type="button"
                                            disabled={pending}
                                            aria-label={`Edit ${event.name}`}
                                            onClick={() => openEditor({
                                                type: "edit",
                                                event
                                            })}
                                            className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
                                        >
                                            <Pencil size={15} />
                                            Edit
                                        </button>

                                        <button
                                            type="button"
                                            disabled={pending}
                                            aria-label={`Add seats to ${event.name}`}
                                            onClick={() => openEditor({
                                                type: "seats",
                                                event
                                            })}
                                            className="flex items-center gap-2 rounded-lg border border-brand-200 px-3 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50 disabled:opacity-50"
                                        >
                                            <Plus size={16} />
                                            Add seats
                                        </button>

                                        <button
                                            type="button"
                                            disabled={pending}
                                            aria-label={`Delete ${event.name}`}
                                            onClick={() => deleteEvent(event)}
                                            className="flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                                        >
                                            <Trash2 size={15} />
                                            Delete
                                        </button>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </>
            )}
        </section>
    );
}
