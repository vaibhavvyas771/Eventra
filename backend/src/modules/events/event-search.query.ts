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

function escapeLikePattern(value: string): string {
    return value.replace(/[!%_]/g, "!$&");
}

export function buildEventSearchQuery(
    filters: EventSearchFilters
): SearchQuery {
    const values: Array<string | number> = [];

    const conditions: string[] = [
        "deleted_at IS NULL",
        "starts_at > statement_timestamp()"
    ];

    function bind(value: string | number): string {
        values.push(value);
        return `$${values.length}`;
    }

    if (filters.name !== undefined) {
        const pattern =
            `%${escapeLikePattern(filters.name)}%`;

        conditions.push(
            `name ILIKE ${bind(pattern)} ESCAPE '!'`
        );
    }

    if (filters.venue !== undefined) {
        const pattern =
            `%${escapeLikePattern(filters.venue)}%`;

        conditions.push(
            `venue ILIKE ${bind(pattern)} ESCAPE '!'`
        );
    }

    if (filters.category !== undefined) {
        conditions.push(
            `LOWER(category) = LOWER(${bind(filters.category)}::text)`
        );
    }

    if (filters.dateFrom !== undefined) {
        conditions.push(
            `starts_at >= ${bind(filters.dateFrom)}::timestamptz`
        );
    }

    if (filters.dateTo !== undefined) {
        conditions.push(
            `starts_at < ${bind(filters.dateTo)}::timestamptz`
        );
    }

    if (filters.minPriceMinor !== undefined) {
        conditions.push(
            `ticket_price_minor >= ${bind(filters.minPriceMinor)}`
        );
    }

    if (filters.maxPriceMinor !== undefined) {
        conditions.push(
            `ticket_price_minor <= ${bind(filters.maxPriceMinor)}`
        );
    }

    const text = `
        SELECT
            id,
            event_code,
            name,
            venue,
            category,
            starts_at,
            ticket_price_minor,
            total_seats,
            seats_available,
            created_at
        FROM events
        WHERE ${conditions.join("\n      AND ")}
        ORDER BY starts_at ASC, id ASC
    `;

    return { text, values };
}
