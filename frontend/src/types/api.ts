export interface User {
    id: number;
    name: string;
    email: string;
    role: "user" | "admin";
}

export interface LoginInput {
    email: string;
    password: string;
}

export interface RegisterInput extends LoginInput {
    name: string;
}

export interface LoginResponse {
    token: string;
    user: User;
}

export interface Event {
    id: number;
    eventCode: string;
    name: string;
    venue: string;
    category: string;
    startsAt: string;
    ticketPriceMinor: number;
    totalSeats: number;
    seatsAvailable: number;
    createdAt: string;
}

export interface EventMetadata {
    eventCode: string;
    name: string;
    venue: string;
    category: string;
    startsAt: string;
    ticketPriceMinor: number;
}

export interface CreateEventInput extends EventMetadata {
    totalSeats: number;
}

export interface EventSearchFilters {
    name?: string;
    venue?: string;
    category?: string;
    dateFrom?: string;
    dateTo?: string;
    minPriceMinor?: number;
    maxPriceMinor?: number;
}

export interface Booking {
    id: number;
    userId: number;
    eventId: number;
    tickets: number;
    unitPriceMinor: number;
    totalPriceMinor: string;
    status: "confirmed" | "cancelled";
    bookedAt: string;
    cancelledAt: string | null;
}

export interface BookingHistory extends Booking {
    canCancel: boolean;

    event: {
        id: number;
        eventCode: string;
        name: string;
        venue: string;
        category: string;
        startsAt: string;
        isDeleted: boolean;
    };
}

export interface DataResponse<T> {
    data: T;
}

export interface ApiErrorBody {
    error: {
        code: string;
        message: string;
        details?: Array<{
            field: string;
            message: string;
        }>;
    };
}
