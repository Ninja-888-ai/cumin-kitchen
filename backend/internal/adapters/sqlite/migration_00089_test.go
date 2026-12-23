package sqlite_test

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/testhelper"
)

func TestMigration00089_PhotoCreditsKeepFoods(t *testing.T) {
	db := openDBAt00085WithSlots(t)
	testhelper.MigrateTo(t, db, 88)
	mustExec(t, db, `UPDATE foods SET image_path = 'foods/x.jpg' WHERE id = (SELECT min(id) FROM foods)`)
	const foods = `SELECT count(*) || '|' || coalesce(max(image_path), '') FROM foods`
	before := queryString(t, db, foods)

	testhelper.MigrateTo(t, db, 89)
	require.Equal(t, before, queryString(t, db, foods))
	require.Equal(t, "0", queryString(t, db, `SELECT count(*) FROM food_photo_credits`))
}
