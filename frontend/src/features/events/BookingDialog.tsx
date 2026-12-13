import {
    useEffect,
    useRef,
    useState,
    type FormEvent
} from "react";

import {
    Ticket,
    X,
    LoaderCircle
} from "lucide-react";

import type { Event } from "../../types/api";

import { formatMoneyMinor } from "../../lib/money";
import { formatEventDate } from "../../lib/format";
import { parseQuantity } from "../../lib/validation";

export function BookingDialog({
    event,
    now,
    pending,
    onDismiss,
    onConfirm
}: {
    event: Event;
    now: number;
    pending: boolean;
    onDismiss: () => void;
    onConfirm: (tickets: number) => void;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    const quantityInput = useRef<HTMLInputElement>(null);

    const [quantity, setQuantity] = useState("1");

    let tickets: number | null = null;
    let validationError = "";

    try {
        tickets = parseQuantity(
            quantity,
            event.seatsAvailable
        );
    } catch (error) {
        validationError = error instanceof Error
            ? error.message
            : "Invalid quantity.";
    }

    const started = Date.parse(event.startsAt) <= now;

    const estimatedTotal = tickets === null
        ? null
        : (
            BigInt(event.ticketPriceMinor) *
            BigInt(tickets)
        ).toString();

    useEffect(() => {
        const element = dialog.current;

        if (element && !element.open) {
            element.showModal();
            quantityInput.current?.focus();
        }
    }, []);

    function dismiss() {
        dialog.current?.close();
        onDismiss();
    }

    function submit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();

        if (
            pending ||
            tickets === null ||
            Date.now() >= Date.parse(event.startsAt)
        ) {
            return;
        }

        onConfirm(tickets);
    }

    return (
        <dialog
            ref={dialog}
            aria-labelledby="booking-title"
            onCancel={e => {
                e.preventDefault();
                dismiss();
            }}
            className="fixed inset-0 m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-slate-950/60"
        >
            <div className="p-6 sm:p-8">
                <div className="flex items-center justify-between">
                    <span className="rounded-xl bg-brand-50 p-3 text-brand-700">
                        <Ticket size={24} />
                    </span>

                    <button
                        type="button"
                        aria-label="Close booking dialog"
                        onClick={dismiss}
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                    >
                        <X size={20} />
                    </button>
                </div>

                <h2
                    id="booking-title"
                    className="mt-5 text-2xl font-bold"
                >
                    Book tickets
                </h2>

                <p className="mt-2 break-words font-medium">
                    {event.name}
                </p>

                <p className="mt-1 text-sm text-slate-500">
                    {event.venue} · {formatEventDate(event.startsAt)}
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
                    <div>
                        <p className="text-xs text-slate-500">
                            Price per ticket
                        </p>

                        <p className="mt-1 break-all font-semibold">
                            {formatMoneyMinor(event.ticketPriceMinor)}
                        </p>
                    </div>

                    <div>
                        <p className="text-xs text-slate-500">
                            Available seats
                        </p>

                        <p className="mt-1 font-semibold text-emerald-700">
                            {event.seatsAvailable}
                        </p>
                    </div>
                </div>

                <form onSubmit={submit} className="mt-6">
                    <label
                        htmlFor="ticket-quantity"
                        className="block text-sm font-semibold"
                    >
                        Number of tickets
                    </label>

                    <input
                        ref={quantityInput}
                        id="ticket-quantity"
                        type="text"
                        inputMode="numeric"
                        value={quantity}
                        disabled={pending}
                        maxLength={10}
                        aria-invalid={Boolean(validationError)}
                        aria-describedby="quantity-help"
                        onChange={e => setQuantity(e.target.value)}
                        className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"
                    />

                    <p
                        id="quantity-help"
                        className={`mt-2 text-xs ${
                            validationError
                                ? "text-red-700"
                                : "text-slate-500"
                        }`}
                    >
                        {validationError ||
                            `You can book up to ${event.seatsAvailable} tickets.`}
                    </p>

                    {started && (
                        <p role="alert" className="mt-3 text-sm text-red-700">
                            This event has already started.
                        </p>
                    )}

                    <div className="mt-6 border-t border-slate-200 pt-4">
                        <p className="text-sm text-slate-500">
                            Estimated total
                        </p>

                        <p className="mt-1 break-all text-2xl font-bold">
                            {estimatedTotal === null
                                ? "—"
                                : formatMoneyMinor(estimatedTotal)}
                        </p>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-slate-500">
                        Final price and availability are confirmed by the server.
                    </p>

                    <button
                        type="submit"
                        disabled={
                            pending ||
                            started ||
                            tickets === null
                        }
                        className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                    >
                        {pending ? (
                            <>
                                <LoaderCircle
                                    size={18}
                                    className="animate-spin"
                                />
                                Confirming…
                            </>
                        ) : "Confirm booking"}
                    </button>
                </form>
            </div>
        </dialog>
    );
}
