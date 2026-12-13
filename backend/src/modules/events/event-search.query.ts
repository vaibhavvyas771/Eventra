export interface EventSearchFilters {
    name?: string;
    venue?: string;
    category?: string;
    dateFrom?: string;
    dateTo?: string;
    minPriceMinor?: number;
    maxPriceMinor?: number;
}

interface SearchQuery {
    text: string;
    values: Array<string | number>;
}

export function buildEventSearchQuery(
    _filters: EventSearchFilters
): SearchQuery {
    throw new Error("Event search not implemented");
}
