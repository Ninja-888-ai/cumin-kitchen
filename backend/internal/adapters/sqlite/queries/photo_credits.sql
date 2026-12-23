-- name: GetFoodPhotoCredit :one
SELECT source, source_page, title, author, license, license_url
FROM food_photo_credits WHERE food_id = ?;

-- name: InsertFoodPhotoCredit :exec
INSERT INTO food_photo_credits (food_id, source, source_page, title, author, license, license_url)
VALUES (?, ?, ?, ?, ?, ?, ?);

-- name: DeleteFoodPhotoCredit :exec
DELETE FROM food_photo_credits WHERE food_id = ?;
