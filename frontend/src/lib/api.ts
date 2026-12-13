import axios, {
    type AxiosRequestConfig
} from "axios";

import type {
    ApiErrorBody,
    LoginInput,
    LoginResponse,
    RegisterInput,
    User,
    Event,
    EventMetadata,
    CreateEventInput,
    EventSearchFilters,
    Booking,
    BookingHistory,
    DataResponse
} from "../types/api";

import {
    getValidSession,
    expireSession
} from "../features/auth/session";

const baseURL =
    import.meta.env.VITE_API_URL ??
    "http://localhost:3000/api";

export const publicHttp = axios.create({
    baseURL,
    timeout: 15000
});

export const protectedHttp = axios.create({
    baseURL,
    timeout: 15000
});

export async function protectedRequest<T>(
    config: AxiosRequestConfig
): Promise<T> {
    const session = getValidSession();

    if (!session) {
        throw new Error("Please log in to continue.");
    }

    try {
        const response = await protectedHttp.request<T>({
            ...config,
            headers: {
                ...config.headers,
                Authorization: `Bearer ${session.accessToken}`
            }
        });

        return response.data;
    } catch (error) {
        if (
            axios.isAxiosError(error) &&
            error.response?.status === 401
        ) {
            expireSession(session.generation);
        }

        throw error;
    }
}

export function getApiError(error: unknown): string {
    if (axios.isAxiosError<ApiErrorBody>(error)) {
        if (!error.response) {
            return "Unable to reach the server. Please try again.";
        }

        if (error.response.status === 429) {
            return "Too many requests. Please try again later.";
        }

        if (error.response.status >= 500) {
            return "The server encountered a problem.";
        }

        return error.response.data?.error?.message
            ?? "The request could not be completed.";
    }

    return "Something went wrong. Please try again.";
}

export function isUnknownMutationOutcome(
    error: unknown
): boolean {
    return axios.isAxiosError(error) && (
        !error.response ||
        error.response.status >= 500
    );
}

export const authApi = {
    async login(input: LoginInput): Promise<LoginResponse> {
        const response = await publicHttp.post<LoginResponse>(
            "/auth/login",
            input
        );

        return response.data;
    },

    async register(input: RegisterInput): Promise<User> {
        const response = await publicHttp.post<{ user: User }>(
            "/auth/register",
            input
        );

        return response.data.user;
    }
};

export const eventsApi = {
    async list(signal?: AbortSignal): Promise<Event[]> {
        const result = await protectedRequest<DataResponse<Event[]>>({
            method: "GET",
            url: "/events",
            signal
        });

        return result.data;
    },

    async search(
        filters: EventSearchFilters,
        signal?: AbortSignal
    ): Promise<Event[]> {
        const result = await protectedRequest<DataResponse<Event[]>>({
            method: "GET",
            url: "/events/search",
            params: filters,
            signal
        });

        return result.data;
    },

    async create(input: CreateEventInput): Promise<Event> {
        const result = await protectedRequest<DataResponse<Event>>({
            method: "POST",
            url: "/events",
            data: input
        });

        return result.data;
    },

    async update(
        id: number,
        input: EventMetadata
    ): Promise<Event> {
        const result = await protectedRequest<DataResponse<Event>>({
            method: "PUT",
            url: `/events/${id}`,
            data: input
        });

        return result.data;
    },

    async remove(id: number): Promise<void> {
        await protectedRequest({
            method: "DELETE",
            url: `/events/${id}`
        });
    },

    async addSeats(
        id: number,
        seats: number
    ): Promise<Event> {
        const result = await protectedRequest<DataResponse<Event>>({
            method: "POST",
            url: `/events/${id}/add-seats`,
            data: { seats }
        });

        return result.data;
    }
};

export const bookingsApi = {
    async book(
        eventId: number,
        tickets: number
    ): Promise<Booking> {
        const result = await protectedRequest<DataResponse<Booking>>({
            method: "POST",
            url: `/events/${eventId}/book`,
            data: { tickets }
        });

        return result.data;
    },

    async history(
        signal?: AbortSignal
    ): Promise<BookingHistory[]> {
        const result = await protectedRequest<
            DataResponse<BookingHistory[]>
        >({
            method: "GET",
            url: "/bookings/me",
            signal
        });

        return result.data;
    },

    async cancel(id: number): Promise<Booking> {
        const result = await protectedRequest<DataResponse<Booking>>({
            method: "POST",
            url: `/bookings/${id}/cancel`
        });

        return result.data;
    }
};
