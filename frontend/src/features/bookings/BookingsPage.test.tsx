import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi
} from "vitest";

import {
    act,
    render,
    screen,
    within
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import { BookingsPage } from "./BookingsPage";
import { bookingsApi } from "../../lib/api";

import type {
    Booking,
    BookingHistory
} from "../../types/api";

const booking: BookingHistory = {
    id: 101,
    userId: 1,
    eventId: 42,
    tickets: 2,
    unitPriceMinor: 50000,
    totalPriceMinor: "100000",
    status: "confirmed",
    bookedAt: new Date().toISOString(),
    cancelledAt: null,
    canCancel: true,

    event: {
        id: 42,
        eventCode: "EVT001",
        name: "Tech Summit",
        venue: "Mumbai",
        category: "conference",
        startsAt: new Date(
            Date.now() + 864000000
        ).toISOString(),
        isDeleted: false
    }
};

const cancelled: BookingHistory = {
    ...booking,
    status: "cancelled",
    cancelledAt: new Date().toISOString(),
    canCancel: false
};

beforeEach(() => {
    vi.spyOn(bookingsApi, "history")
        .mockResolvedValue([booking]);

    vi.spyOn(bookingsApi, "cancel")
        .mockResolvedValue(cancelled);

    vi.spyOn(window, "confirm")
        .mockReturnValue(true);
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe("My bookings", () => {
    it("displays booking history and historical price", async () => {
        render(<BookingsPage />);

        expect(await screen.findByRole("heading", {
            name: "Tech Summit"
        })).toBeInTheDocument();

        expect(screen.getByText("₹1,000.00"))
            .toBeInTheDocument();

        expect(screen.getByText("2 tickets"))
            .toBeInTheDocument();
    });

    it("displays an empty state", async () => {
        vi.mocked(bookingsApi.history)
            .mockResolvedValue([]);

        render(<BookingsPage />);

        expect(await screen.findByText("No bookings yet"))
            .toBeInTheDocument();
    });

    it("preserves cancelled bookings", async () => {
        vi.mocked(bookingsApi.history)
            .mockResolvedValue([cancelled]);

        render(<BookingsPage />);

        expect(await within(await screen.findByRole("article")).findByText("Cancelled"))
            .toBeInTheDocument();

        expect(screen.queryByRole("button", {
            name: "Cancel booking"
        })).not.toBeInTheDocument();
    });

    it("preserves bookings associated with deleted events", async () => {
        vi.mocked(bookingsApi.history)
            .mockResolvedValue([{
                ...cancelled,
                event: {
                    ...booking.event,
                    isDeleted: true
                }
            }]);

        render(<BookingsPage />);

        expect(await screen.findByText("Archived event"))
            .toBeInTheDocument();

        expect(screen.getByText("₹1,000.00"))
            .toBeInTheDocument();
    });

    it("does not allow cancellation after an event starts", async () => {
        vi.mocked(bookingsApi.history)
            .mockResolvedValue([{
                ...booking,
                event: {
                    ...booking.event,
                    startsAt: new Date(
                        Date.now() - 1000
                    ).toISOString()
                }
            }]);

        render(<BookingsPage />);

        await screen.findByRole("heading", {
            name: "Tech Summit"
        });

        expect(screen.queryByRole("button", {
            name: "Cancel booking"
        })).not.toBeInTheDocument();
    });

    it("cancels a booking and refreshes history", async () => {
        vi.mocked(bookingsApi.history)
            .mockResolvedValueOnce([booking])
            .mockResolvedValueOnce([cancelled]);

        const user = userEvent.setup();

        render(<BookingsPage />);

        await user.click(await screen.findByRole("button", {
            name: "Cancel booking"
        }));

        expect(bookingsApi.cancel)
            .toHaveBeenCalledWith(101);

        expect(await within(await screen.findByRole("article")).findByText("Cancelled"))
            .toBeInTheDocument();

        expect(screen.getByText(
            "Booking cancelled successfully."
        )).toBeInTheDocument();
    });

    it("does not cancel when confirmation is declined", async () => {
        vi.mocked(window.confirm)
            .mockReturnValue(false);

        const user = userEvent.setup();

        render(<BookingsPage />);

        await user.click(await screen.findByRole("button", {
            name: "Cancel booking"
        }));

        expect(bookingsApi.cancel)
            .not.toHaveBeenCalled();
    });

    it("prevents duplicate cancellation submissions", async () => {
        let resolve!: (value: Booking) => void;

        vi.mocked(bookingsApi.cancel)
            .mockReturnValue(new Promise(done => {
                resolve = done;
            }));

        const user = userEvent.setup();

        render(<BookingsPage />);

        await user.dblClick(await screen.findByRole("button", {
            name: "Cancel booking"
        }));

        expect(bookingsApi.cancel)
            .toHaveBeenCalledTimes(1);

        vi.mocked(bookingsApi.history)
            .mockResolvedValue([cancelled]);

        await act(async () => resolve(cancelled));
    });

    it("refreshes history after a cancellation conflict", async () => {
        vi.mocked(bookingsApi.cancel)
            .mockRejectedValue({
                isAxiosError: true,
                response: {
                    status: 409,
                    data: {
                        error: {
                            message: "This booking has already been cancelled."
                        }
                    }
                }
            });

        const user = userEvent.setup();

        render(<BookingsPage />);

        await user.click(await screen.findByRole("button", {
            name: "Cancel booking"
        }));

        expect(await screen.findByRole("alert"))
            .toHaveTextContent(
                "This booking has already been cancelled."
            );

        expect(bookingsApi.history)
            .toHaveBeenCalledTimes(2);
    });
});
