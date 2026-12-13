import type { EventSearchFilters } from "../types/api";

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

export function parsePriceMinor(_input: string): number {
    throw new Error("Not implemented");
}

export function parseQuantity(
    _input: string,
    _maximum: number
): number {
    throw new Error("Not implemented");
}

export function buildSearchFilters(
    _form: SearchForm
): EventSearchFilters {
    throw new Error("Not implemented");
}
