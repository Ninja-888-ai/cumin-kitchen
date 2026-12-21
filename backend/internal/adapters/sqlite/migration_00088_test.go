package sqlite_test

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/testhelper"
)

func TestMigration00088_EmptyTemplatesKeepPlan(t *testing.T) {
	db := openDBAt00085WithSlots(t)
	testhelper.MigrateTo(t, db, 87)
	mustExec(t, db, `INSERT INTO presets (name) VALUES ('Lunch')`)
	const plan = `SELECT id || '|' || slot_id || '|' || date FROM plates`
	require.Equal(t, "3|1|2026-11-02", queryString(t, db, plan))
	require.Equal(t, "0", queryString(t, db, `SELECT count(*) FROM sqlite_master WHERE name = 'week_templates'`))

	testhelper.MigrateTo(t, db, 88)
	require.Equal(t, "0", queryString(t, db, `SELECT count(*) FROM week_templates`))
	require.Equal(t, "3|1|2026-11-02", queryString(t, db, plan))
	require.Equal(t, "Lunch", queryString(t, db, `SELECT name FROM presets`))
	require.Equal(t, "1", queryString(t, db, `SELECT count(*) FROM availability_overrides WHERE slot_id = 7`))
}
