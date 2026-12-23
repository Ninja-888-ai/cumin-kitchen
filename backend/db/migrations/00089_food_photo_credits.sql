-- +goose Up
-- Who made a recipe's photo and under which license, for a photo picked in
-- the photo look-up. A photo the household took or uploaded has no row.
CREATE TABLE food_photo_credits (
    food_id     INTEGER PRIMARY KEY REFERENCES foods(id) ON DELETE CASCADE,
    source      TEXT NOT NULL,
    source_page TEXT NOT NULL,
    title       TEXT NOT NULL,
    author      TEXT NOT NULL,
    license     TEXT NOT NULL,
    license_url TEXT NOT NULL,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- +goose Down
DROP TABLE food_photo_credits;
