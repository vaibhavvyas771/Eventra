import type { EventSearchFilters } from "../types/api";

export const MAX_INTEGER = 2147483647;

export const emptySearchForm = {
    name: "",
    venue: "",
    category: "",
    dateFrom: "",
    dateTo: "",
    minPrice: "",
    maxPrice: ""
};

export type SearchForm = typeof emptySearchForm;

export function parsePriceMinor(input: string): number {
    const value = input.trim();

    if (!/^\d{1,8}(\.\d{1,2})?$/.test(value)) {
        throw new Error(
            "Enter a valid non-negative price with up to two decimal places."
        );
    }

    const [whole, fraction = ""] = value.split(".");

    const minor =
        BigInt(whole!) * 100n +
        BigInt(fraction.padEnd(2, "0"));

    if (minor > BigInt(MAX_INTEGER)) {
        throw new Error("Price exceeds the supported limit.");
    }

    return Number(minor);
}

export function parseQuantity(
    input: string,
    maximum: number
): number {
    if (!/^[1-9]\d{0,9}$/.test(input)) {
        throw new Error("Enter a positive whole number.");
    }

    const quantity = Number(input);

    if (quantity > maximum || quantity > MAX_INTEGER) {
        throw new Error(
            `Quantity cannot exceed ${Math.min(maximum, MAX_INTEGER)}.`
        );
    }

    return quantity;
}

function localDate(
    value: string,
    nextDay = false
): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new Error("Invalid date.");
    }

    const date = new Date(`${value}T00:00:00`);

    const [year, month, day] = value.split("-").map(Number);

    if (
        Number.isNaN(date.getTime()) ||
        date.getFullYear() !== year ||
        date.getMonth() + 1 !== month ||
        date.getDate() !== day
    ) {
        throw new Error("Invalid date.");
    }

    if (nextDay) {
        date.setDate(date.getDate() + 1);
    }

    return date.toISOString();
}

export function buildSearchFilters(
    form: SearchForm
): EventSearchFilters {
    const filters: EventSearchFilters = {};

    if (form.name.trim()) {
        filters.name = form.name.trim();
    }

    if (form.venue.trim()) {
        filters.venue = form.venue.trim();
    }

    if (form.category.trim()) {
        filters.category = form.category.trim();
    }

    if (form.dateFrom) {
        filters.dateFrom = localDate(form.dateFrom);
    }

    if (form.dateTo) {
        filters.dateTo = localDate(form.dateTo, true);
    }

    if (
        filters.dateFrom &&
        filters.dateTo &&
        Date.parse(filters.dateFrom) >= Date.parse(filters.dateTo)
    ) {
        throw new Error("End date cannot precede start date.");
    }

    if (form.minPrice.trim()) {
        filters.minPriceMinor =
            parsePriceMinor(form.minPrice);
    }

    if (form.maxPrice.trim()) {
        filters.maxPriceMinor =
            parsePriceMinor(form.maxPrice);
    }

    if (
        filters.minPriceMinor !== undefined &&
        filters.maxPriceMinor !== undefined &&
        filters.minPriceMinor > filters.maxPriceMinor
    ) {
        throw new Error(
            "Maximum price cannot be below minimum price."
        );
    }

    return filters;
}
