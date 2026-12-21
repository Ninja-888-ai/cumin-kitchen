-- +goose Up
CREATE TABLE week_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    -- Unicode case folding is done by the application before each write.
    name_key TEXT NOT NULL UNIQUE,
    meals_json TEXT NOT NULL
);

-- +goose Down
DROP TABLE week_templates;
