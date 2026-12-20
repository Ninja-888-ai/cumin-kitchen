-- +goose Up
-- Old rows have no provenance. Only mass units are safe to convert by
-- unit alone. Leave the saved nutrition weights untouched.
ALTER TABLE food_components ADD COLUMN grams_source TEXT NOT NULL DEFAULT 'fallback';
UPDATE food_components SET grams_source = 'direct' WHERE unit = 'g';
UPDATE food_components SET grams_source = 'default' WHERE unit IN ('kg', 'mg', 'lb', 'oz');

-- Kitchen settings apply to a whole food. Shop can make an exception
-- for a single line, shared across shopping ranges and devices.
CREATE TABLE shopping_line_home (
    line_id TEXT PRIMARY KEY NOT NULL,
    food_id INTEGER NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
    at_home INTEGER NOT NULL CHECK (at_home IN (0, 1))
);

-- +goose Down
DROP TABLE shopping_line_home;
ALTER TABLE food_components DROP COLUMN grams_source;
