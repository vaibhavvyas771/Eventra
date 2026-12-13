
CREATE TABLE bookings (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id INTEGER NOT NULL,
    event_id INTEGER NOT NULL,

    tickets INTEGER NOT NULL,

    unit_price_minor INTEGER NOT NULL,
    total_price_minor BIGINT NOT NULL,

    status TEXT NOT NULL DEFAULT 'confirmed',

    booked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    cancelled_at TIMESTAMPTZ,

    CONSTRAINT bookings_user_fk
        FOREIGN KEY (user_id)
        REFERENCES users (id)
        ON DELETE RESTRICT,

    CONSTRAINT bookings_event_fk
        FOREIGN KEY (event_id)
        REFERENCES events (id)
        ON DELETE RESTRICT,

    CONSTRAINT bookings_tickets_positive
        CHECK (tickets >= 1),

    CONSTRAINT bookings_unit_price_valid
        CHECK (unit_price_minor >= 0),

    CONSTRAINT bookings_total_consistent
        CHECK (
            total_price_minor >= 0
            AND total_price_minor =
                unit_price_minor::BIGINT * tickets
        ),

    CONSTRAINT bookings_status_valid
        CHECK (status IN ('confirmed', 'cancelled')),

    CONSTRAINT bookings_cancellation_consistent
        CHECK (
            (
                status = 'confirmed'
                AND cancelled_at IS NULL
            )
            OR
            (
                status = 'cancelled'
                AND cancelled_at IS NOT NULL
                AND cancelled_at >= booked_at
            )
        )
);

CREATE INDEX bookings_user_history_idx
    ON bookings (user_id, booked_at DESC);

CREATE INDEX bookings_event_status_idx
    ON bookings (event_id, status);
