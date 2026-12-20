-- +goose Up
-- Old rows have no provenance. Only mass units are safe to convert by
-- unit alone. Leave the saved nutrition weights untouched.
ALTER TABLE food_components ADD COLUMN grams_source TEXT NOT NULL DEFAULT 'fallback';
UPDATE food_components SET grams_source = 'direct' WHERE unit = 'g';
UPDATE food_components SET grams_source = 'default' WHERE unit IN ('kg', 'mg', 'lb', 'oz');
-- A saved volume that differs from the water conversion has an unknown
-- density. Treat it as an estimate, never as proof of a recorded portion.
UPDATE food_components SET grams_source = 'estimate'
WHERE abs(grams - amount * CASE unit
    WHEN 'ml' THEN 1 WHEN 'l' THEN 1000 WHEN 'cl' THEN 10 WHEN 'dl' THEN 100
    WHEN 'tbsp' THEN 15 WHEN 'tsp' THEN 5 WHEN 'cup' THEN 240
    WHEN 'floz' THEN 29.5735 WHEN 'pt' THEN 473.176
    WHEN 'qt' THEN 946.353 WHEN 'gal' THEN 3785.41
END) > 0.000001;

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
