package sqlite_test

import (
	"context"
	"database/sql"
	"testing"

	"github.com/pressly/goose/v3"
	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/adapters/sqlite"
	"github.com/jaltszeimer/plantry/backend/internal/domain/food"
	"github.com/jaltszeimer/plantry/backend/internal/testhelper"
)

func TestMigration00087_LegacyWeights(t *testing.T) {
	conn, err := sql.Open("sqlite", ":memory:")
	require.NoError(t, err)
	conn.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = conn.Close() })
	testhelper.MigrateTo(t, conn, 86)
	mustExec(t, conn, `INSERT INTO foods (id, name, kind, source) VALUES (1, 'Flour', 'leaf', 'manual')`)
	mustExec(t, conn, `INSERT INTO foods (id, name, kind, reference_portions) VALUES (2, 'Bread', 'composed', 2)`)
	mustExec(t, conn, `INSERT INTO food_components (parent_id, child_id, amount, unit, grams)
		VALUES (2, 1, 1, 'cup', 127), (2, 1, 1, 'lb', 453.592), (2, 1, 100, 'g', 100),
		       (2, 1, 1, 'cup', 240)`)

	testhelper.MigrateTo(t, conn, 87)
	recipe, err := sqlite.NewFoodRepo(conn).Get(context.Background(), 2)
	require.NoError(t, err)
	require.Len(t, recipe.Children, 4)
	require.Equal(t, food.GramsSourceEstimate, recipe.Children[0].GramsSource)
	require.Equal(t, 127.0, recipe.Children[0].Grams)
	require.Equal(t, food.GramsSourceDefault, recipe.Children[1].GramsSource)
	require.Equal(t, food.GramsSourceDirect, recipe.Children[2].GramsSource)
	require.Equal(t, food.GramsSourceFallback, recipe.Children[3].GramsSource)

	require.NoError(t, goose.DownTo(conn, "migrations", 86))
	require.Equal(t, "4", queryString(t, conn, "SELECT COUNT(*) FROM food_components"))
	testhelper.MigrateTo(t, conn, 87)
}
