
CREATE TABLE events (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    event_code TEXT NOT NULL,
    name TEXT NOT NULL,
    venue TEXT NOT NULL,
    category TEXT NOT NULL,

    starts_at TIMESTAMPTZ NOT NULL,

    ticket_price_minor INTEGER NOT NULL,

    total_seats INTEGER NOT NULL,
    seats_available INTEGER NOT NULL,

    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT events_event_code_unique
        UNIQUE (event_code),

    CONSTRAINT events_event_code_normalized
        CHECK (
            length(btrim(event_code)) > 0
            AND event_code = upper(btrim(event_code))
        ),

    CONSTRAINT events_name_not_blank
        CHECK (length(btrim(name)) > 0),

    CONSTRAINT events_venue_not_blank
        CHECK (length(btrim(venue)) > 0),

    CONSTRAINT events_category_not_blank
        CHECK (length(btrim(category)) > 0),

    CONSTRAINT events_price_non_negative
        CHECK (ticket_price_minor >= 0),

    CONSTRAINT events_inventory_valid
        CHECK (
            total_seats >= 0
            AND seats_available >= 0
            AND seats_available <= total_seats
        )
);

CREATE INDEX events_active_starts_at_idx
    ON events (starts_at)
    WHERE deleted_at IS NULL;
