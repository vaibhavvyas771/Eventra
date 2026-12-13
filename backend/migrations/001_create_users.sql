
CREATE TABLE users (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    name TEXT NOT NULL,

    email TEXT NOT NULL,

    password_hash TEXT NOT NULL,

    role TEXT NOT NULL DEFAULT 'user',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT users_name_not_blank
        CHECK (length(btrim(name)) > 0),

    CONSTRAINT users_email_not_blank
        CHECK (length(btrim(email)) > 0),

    CONSTRAINT users_email_normalized
        CHECK (email = lower(btrim(email))),

    CONSTRAINT users_email_unique
        UNIQUE (email),

    CONSTRAINT users_password_hash_not_blank
        CHECK (length(btrim(password_hash)) > 0),

    CONSTRAINT users_role_valid
        CHECK (role IN ('user', 'admin'))
);
