package plate_test

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/availability"
	"github.com/jaltszeimer/plantry/backend/internal/domain/plate"
	"github.com/jaltszeimer/plantry/backend/internal/domain/settings"
	"github.com/jaltszeimer/plantry/backend/internal/testhelper/testsvc"
)

func templateRange(e *env, from time.Time, days int) []plate.Plate {
	e.t.Helper()
	rows, err := e.svc.Range(e.ctx, from, from.AddDate(0, 0, days-1))
	require.NoError(e.t, err)
	return rows
}

func TestCuminStep2WeekTemplate(t *testing.T) {
	e := newEnv(t)
	e.set(settings.KeyPlanShoppingDay, "5") // Saturday
	start := day("2026-11-07")
	rice := cuminRecipe(e, "Rice chili", 4, e.rice, 300, "g")
	prior := e.create("2026-11-06", e.dinner, nil, composed(rice.ID, 1))
	e.create("2026-11-07", e.lunch, f64(1), linked(rice.ID, 0.5, sessionOf(prior, 0)))
	dinner := e.create("2026-11-07", e.dinner, f64(3), composed(rice.ID, 1))
	id := sessionOf(dinner, 0)
	_, err := e.svc.AddLeftovers(e.ctx, id, []plate.CellKey{cell("2026-11-08", e.lunch)})
	require.NoError(t, err)
	note := "Dinner guests"
	_, err = e.svc.Update(e.ctx, dinner.ID, plate.PlatePatch{SetNote: true, Note: &note})
	require.NoError(t, err)
	e.set(settings.KeyPlanFreezingEnabled, "true")
	e.exec("UPDATE foods SET freezable = 1 WHERE id = ?", rice.ID)
	_, err = e.svc.SetSessionPortions(e.ctx, id, plate.SessionPortions{Portions: 9, FrozenPortions: 2, Note: &note})
	require.NoError(t, err)
	_, _, err = e.avail.SetOverride(e.ctx, availability.OverrideInput{
		Date: day("2026-11-09"), SlotID: e.dinner, Mode: availability.ModeNone, Note: &note,
	})
	require.NoError(t, err)
	e.create("2026-11-13", e.dinner, f64(5), grams(e.rice, 10), composed(rice.ID, 1))

	before := templateRange(e, start, 7)
	batch, outside := e.session(id), e.session(sessionOf(prior, 0))
	shop := cuminLines(e, start)
	saved, err := testsvc.Templates(e.db, e.svc, e.avail).Save(e.ctx, "Saturday", start)
	require.NoError(t, err)
	require.Equal(t, 4, saved.MealCount)
	var raw string
	require.NoError(t, e.db.QueryRow("SELECT meals_json FROM week_templates WHERE id = ?", saved.ID).Scan(&raw))
	for _, forbidden := range []string{"eaters", "note", "guest", "override", "attendance", "frozen", "plate_id", "cook_session_id", `"id":`, "2026-"} {
		require.NotContains(t, raw, forbidden)
	}
	require.Contains(t, raw, `"version":1`)
	require.Contains(t, raw, `"cook_day":0`)
	require.Contains(t, raw, `"day":6`)
	require.NotContains(t, raw, `"portions":9`)

	used := map[int64]bool{id: true, outside.ID: true, sessionOf(&before[3], 1): true}
	for i, eaters := range []float64{2, 3} {
		e.exec("UPDATE user_profile SET household_portions = ? WHERE id = 1", eaters)
		target := start.AddDate(0, 0, 7*(i+1))
		svc := testsvc.Templates(e.db, e.svc, e.avail)
		result, err := svc.Apply(e.ctx, saved.ID, target, true)
		require.NoError(t, err)
		plates := templateRange(e, target, 7)
		require.Len(t, plates, 4)
		require.Len(t, result.CreatedPlateIDs, len(plates))
		for j, p := range plates {
			require.Equal(t, result.CreatedPlateIDs[j], p.ID)
			require.Equal(t, eaters, p.Eaters)
			require.Nil(t, p.Note)
		}
		first, cook, lunch, last := &plates[0], &plates[1], &plates[2], &plates[3]
		require.Equal(t, plate.CellKey{Date: target, SlotID: e.lunch}, first.Cell())
		require.Equal(t, plate.CellKey{Date: target, SlotID: e.dinner}, cook.Cell())
		require.Equal(t, plate.CellKey{Date: target.AddDate(0, 0, 1), SlotID: e.lunch}, lunch.Cell())
		require.Equal(t, plate.CellKey{Date: target.AddDate(0, 0, 6), SlotID: e.dinner}, last.Cell())
		require.Equal(t, e.rice, last.Components[0].FoodID)
		require.Equal(t, f64(10), last.Components[0].Grams)
		require.Equal(t, rice.ID, last.Components[1].FoodID)
		fresh, shared, friday := e.session(sessionOf(first, 0)), e.session(sessionOf(cook, 0)), e.session(sessionOf(last, 1))
		for _, b := range []*plate.SessionView{fresh, shared, friday} {
			require.False(t, used[b.ID])
			used[b.ID] = true
			require.Nil(t, b.Note)
			require.Zero(t, b.FrozenPortions)
		}
		require.Equal(t, first.Cell(), fresh.CookCell())
		require.Equal(t, eaters*0.5, fresh.Portions)
		require.Equal(t, cook.Cell(), shared.CookCell())
		require.Equal(t, shared.ID, sessionOf(lunch, 0))
		require.Equal(t, eaters*2, shared.Portions)
		require.Len(t, shared.Links, 2)
		require.Equal(t, plate.KindLeftover, shared.Links[1].Kind)
		require.Equal(t, last.Cell(), friday.CookCell())
		mode, err := e.avail.ModeAt(e.ctx, target.AddDate(0, 0, 2), e.dinner)
		require.NoError(t, err)
		require.Equal(t, availability.ModePlan, mode)
		lines := cuminLines(e, target)
		require.Len(t, lines, 1)
		require.Equal(t, eaters*(3.5*75+10), lines[0].TotalGrams)
		require.Equal(t, before, templateRange(e, start, 7))
		require.Equal(t, batch, e.session(id))
		require.Equal(t, outside, e.session(outside.ID))
		require.Equal(t, shop, cuminLines(e, start))
		got, absent, err := e.avail.NoneOverride(e.ctx, start.AddDate(0, 0, 2), e.dinner)
		require.NoError(t, err)
		require.True(t, absent)
		require.Equal(t, &note, got)
	}
}

func TestCuminWeekTemplateRollbackAndSharedBatch(t *testing.T) {
	e := newEnv(t)
	svc := testsvc.Templates(e.db, e.svc, e.avail)
	rice := cuminRecipe(e, "Rice chili", 4, e.rice, 300, "g")
	e.create(mon, e.lunch, nil, composed(rice.ID, 1))
	e.create(tue, e.dinner, nil, grams(e.rice, 15))
	saved, err := svc.Save(e.ctx, "Week", day(mon))
	require.NoError(t, err)
	start := day("2026-11-09")
	extra := e.create("2026-11-11", e.dinner, nil, composed(rice.ID, 1))
	require.Equal(t, plate.StateConfirmed, extra.State)
	shared := e.create("2026-11-15", e.dinner, nil, composed(rice.ID, 1))
	id := sessionOf(shared, 0)
	_, err = e.svc.AddLeftovers(e.ctx, id, []plate.CellKey{cell("2026-11-16", e.lunch)})
	require.NoError(t, err)
	note := "Away"
	_, _, err = e.avail.SetOverride(e.ctx, availability.OverrideInput{
		Date: start, SlotID: e.dinner, Mode: availability.ModeNone, Note: &note,
	})
	require.NoError(t, err)
	before := templateRange(e, start, 8)
	session, other := e.session(id), e.session(sessionOf(extra, 0))
	items := cuminLines(e, start)
	events, batches := e.count("plate_events"), e.count("cook_sessions")
	// Fail the second insertion only after the pinned meal has gone and
	// the first new plate has landed. This exercises the outer rollback.
	e.exec(`CREATE TRIGGER fail_apply BEFORE INSERT ON plates
		WHEN NEW.date = '2026-11-10' AND NOT EXISTS (SELECT 1 FROM plates WHERE date = '2026-11-11')
		AND EXISTS (SELECT 1 FROM plates WHERE date = '2026-11-09')
		BEGIN SELECT RAISE(ABORT, 'forced after clear'); END`)
	out, err := svc.Apply(e.ctx, saved.ID, start, true)
	require.ErrorContains(t, err, "forced after clear")
	require.Nil(t, out)
	require.Equal(t, before, templateRange(e, start, 8))
	require.Equal(t, session, e.session(id))
	require.Equal(t, other, e.session(other.ID))
	require.Equal(t, items, cuminLines(e, start))
	require.Equal(t, events, e.count("plate_events"))
	require.Equal(t, batches, e.count("cook_sessions"))

	e.exec("DROP TRIGGER fail_apply")
	out, err = svc.Apply(e.ctx, saved.ID, start, true)
	require.NoError(t, err)
	require.Len(t, out.Removed.Plates, 2)
	require.Len(t, out.Removed.Sessions, 1)
	require.Len(t, templateRange(e, start, 7), 2)
	require.Nil(t, e.plateAt("2026-11-11", e.dinner))
	require.Nil(t, e.plateAt("2026-11-15", e.dinner))
	_, err = e.svc.CookSession(e.ctx, other.ID)
	require.ErrorIs(t, err, domain.ErrNotFound)
	left := e.session(id)
	require.Len(t, left.Links, 1)
	require.Equal(t, before[2].ID, left.Links[0].PlateID)
	require.Equal(t, cell("2026-11-16", e.lunch), left.CookCell())
	require.Equal(t, 2.0, left.Portions)
	got, ok, err := e.avail.NoneOverride(e.ctx, start, e.dinner)
	require.NoError(t, err)
	require.True(t, ok)
	require.Equal(t, &note, got)
	require.Equal(t, 180.0, cuminLines(e, start)[0].TotalGrams)
}
