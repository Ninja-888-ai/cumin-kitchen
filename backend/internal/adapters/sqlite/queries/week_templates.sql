-- name: CreateWeekTemplate :one
INSERT INTO week_templates (name, name_key, meals_json) VALUES (?, ?, ?) RETURNING id;

-- name: DeleteWeekTemplate :execrows
DELETE FROM week_templates WHERE id = ?;

-- name: GetWeekTemplate :one
SELECT * FROM week_templates WHERE id = ?;

-- name: ListWeekTemplates :many
SELECT * FROM week_templates ORDER BY name_key;

-- name: RenameWeekTemplate :one
UPDATE week_templates SET name = ?, name_key = ? WHERE id = ? RETURNING *;
