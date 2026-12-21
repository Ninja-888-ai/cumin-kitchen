package handlers_test

import (
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/domain/availability"
	"github.com/jaltszeimer/plantry/backend/internal/domain/plate"
	"github.com/jaltszeimer/plantry/backend/internal/testhelper/testsvc"
	transport "github.com/jaltszeimer/plantry/backend/internal/transport/http"
	"github.com/jaltszeimer/plantry/backend/internal/transport/http/handlers"
)

const (
	templatesPath = "/api/templates"
	saveTemplate  = `{"name":"  Été Σ  ","source_start":"2027-01-04"}`
	applyTemplate = `{"target_start":"2027-01-11","confirm":true}`
)

func templateRouter(a *planAPI) (*plate.Service, *availability.Service) {
	plates, avail := testsvc.PlanAt(a.db, nil, func() time.Time { return time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC) })
	a.router = transport.NewRouter(slog.New(slog.NewTextHandler(io.Discard, nil)), http.NotFoundHandler(), transport.Handlers{
		Templates: handlers.NewTemplateHandler(testsvc.Templates(a.db, plates, avail)),
		Plates:    handlers.NewPlateHandler(plates),
		PlanWrite: handlers.NewPlanWriteHandler(plates),
	})
	return plates, avail
}

func templatePlate(a *planAPI, date string, slot, food int64) (int64, int64) {
	a.t.Helper()
	code, p := a.do("POST", "/api/plates", fmt.Sprintf(`{"date":%q,"slot_id":%d,"eaters":3,"note":"old note","components":[{"food_id":%d}]}`, date, slot, food))
	require.Equal(a.t, 201, code, p)
	return int64(p["id"].(float64)), int64(p["components"].([]any)[0].(map[string]any)["cook_session_id"].(float64))
}

func templateRequest(a *planAPI, method, path, body string, status int) map[string]any {
	a.t.Helper()
	code, out := a.do(method, path, body)
	require.Equal(a.t, status, code, out)
	return out
}

func TestWeekTemplateHTTP_CRUD(t *testing.T) {
	a := newPlanAPI(t)
	templateRouter(a)
	pid, _ := templatePlate(a, "2027-01-04", a.dinner, a.chili)
	list := func(want string) {
		t.Helper()
		w := httptest.NewRecorder()
		a.router.ServeHTTP(w, apiRequest("GET", templatesPath, ""))
		require.Equal(t, 200, w.Code)
		require.JSONEq(t, want, w.Body.String())
	}
	list("[]")
	got := templateRequest(a, "POST", templatesPath, saveTemplate, 201)
	require.Equal(t, map[string]any{"id": 1.0, "name": "Été Σ", "meal_count": 1.0}, got)
	templateRequest(a, "POST", templatesPath, `{"name":"alpha","source_start":"2027-01-04"}`, 201)
	templateRouter(a) // a fresh service and repository read the persisted document
	list(`[{"id":2,"name":"alpha","meal_count":1},{"id":1,"name":"Été Σ","meal_count":1}]`)
	got = templateRequest(a, "PATCH", templatesPath+"/1", `{"name":"  ÉTÉ ς "}`, 200)
	require.Equal(t, "ÉTÉ ς", got["name"])
	require.EqualValues(t, 1, got["meal_count"])
	got = templateRequest(a, "PATCH", templatesPath+"/1", `{"name":"Busy week"}`, 200)
	require.Equal(t, "Busy week", got["name"])
	templateRequest(a, "DELETE", templatesPath+"/2", "", 204)
	list(`[{"id":1,"name":"Busy week","meal_count":1}]`)
	templateRequest(a, "DELETE", templatesPath+"/1", "", 204)
	list("[]")
	p := templateRequest(a, "GET", fmt.Sprintf("/api/plates/%d", pid), "", 200)
	require.Equal(t, "old note", p["note"])
}

func TestWeekTemplateHTTP_Validation(t *testing.T) {
	a := newPlanAPI(t)
	templateRouter(a)
	templatePlate(a, "2027-01-04", a.dinner, a.chili)
	target, _ := templatePlate(a, "2027-01-11", a.dinner, a.curry)
	templateRequest(a, "POST", templatesPath, saveTemplate, 201)
	templateRequest(a, "POST", templatesPath, `{"name":"Busy week","source_start":"2027-01-04"}`, 201)
	for _, tc := range []struct {
		method, suffix, body string
		status               int
		key                  string
	}{
		{"POST", "", "{", 400, "error.invalid_body"},
		{"POST", "", `{"name":"  ","source_start":"2027-01-04"}`, 400, "error.invalid_body"},
		{"POST", "", `{"name":"x","source_start":"2027-02-30"}`, 400, "error.invalid_date"},
		{"POST", "", `{"name":"x","source_start":"2027-01-05"}`, 400, "error.plan.invalid_start"},
		{"POST", "", `{"name":"x","source_start":"2027-01-18"}`, 400, "error.template.empty_week"},
		{"POST", "", `{"name":" été σ ","source_start":"2027-01-04"}`, 409, "error.template.duplicate_name"},
		{"POST", "", `{"name":"Busy Week","source_start":"2027-01-04"}`, 409, "error.template.duplicate_name"},
		{"PATCH", "/1", `{"name":" "}`, 400, "error.invalid_body"},
		{"PATCH", "/2", `{"name":"été ς"}`, 409, "error.template.duplicate_name"},
		{"PATCH", "/3", `{"name":"Other"}`, 404, "error.not_found"},
		{"DELETE", "/3", "", 404, "error.not_found"},
		{"DELETE", "/x", "", 400, "error.invalid_id"},
		{"POST", "/3/apply", applyTemplate, 404, "error.not_found"},
		{"POST", "/0/apply", applyTemplate, 400, "error.invalid_id"},
		{"POST", "/1/apply", `{"target_start":"2027-01-11"}`, 400, "error.invalid_body"},
		{"POST", "/1/apply", `{"target_start":"2027-01-11","confirm":false}`, 400, "error.invalid_body"},
		{"POST", "/1/apply", applyTemplate + "{}", 400, "error.invalid_body"},
		{"POST", "/1/apply", `{"target_start":"bad","confirm":true}`, 400, "error.invalid_date"},
		{"POST", "/1/apply", `{"target_start":"2027-01-12","confirm":true}`, 400, "error.plan.invalid_start"},
	} {
		got := templateRequest(a, tc.method, templatesPath+tc.suffix, tc.body, tc.status)
		require.Equal(t, tc.key, got["message_key"], tc.body)
	}
	templateRequest(a, "GET", fmt.Sprintf("/api/plates/%d", target), "", 200)
}

func TestWeekTemplateHTTP_Conflicts(t *testing.T) {
	a := newPlanAPI(t)
	plates, avail := templateRouter(a)
	ctx := t.Context()
	source, id := templatePlate(a, "2027-01-05", a.lunch, a.chili)
	target, _ := templatePlate(a, "2027-01-13", a.dinner, a.curry)
	monday := time.Date(2027, 1, 4, 0, 0, 0, 0, time.UTC)
	_, err := plates.MoveCook(ctx, id, plate.CellKey{Date: monday, SlotID: a.dinner})
	require.NoError(t, err)
	templateRequest(a, "POST", templatesPath, saveTemplate, 201)
	templateRequest(a, "DELETE", fmt.Sprintf("/api/plates/%d", source), "", 200)
	conflict := func(key string) any {
		t.Helper()
		got := templateRequest(a, "POST", templatesPath+"/1/apply", applyTemplate, 409)
		require.Equal(t, key, got["message_key"])
		templateRequest(a, "GET", fmt.Sprintf("/api/plates/%d", target), "", 200)
		return got["params"]
	}
	_, _, err = avail.SetOverride(ctx, availability.OverrideInput{Date: monday.AddDate(0, 0, 7), SlotID: a.dinner, Mode: availability.ModeNone})
	require.NoError(t, err)
	dinner := map[string]any{"day": "Monday", "date": "2027-01-11", "meal": "dinner", "slot_id": strconv.FormatInt(a.dinner, 10)}
	require.Equal(t, dinner, conflict("error.plate.cell_unavailable"))
	note, ok, err := avail.NoneOverride(ctx, monday.AddDate(0, 0, 7), a.dinner)
	require.NoError(t, err)
	require.True(t, ok)
	require.Nil(t, note)
	require.NoError(t, avail.ClearOverride(ctx, monday.AddDate(0, 0, 7), a.dinner))
	require.NoError(t, avail.SetDefaults(ctx, []availability.Default{{Weekday: 1, SlotID: a.lunch, Mode: availability.ModeNone}}))
	require.Equal(t, map[string]any{"day": "Tuesday", "date": "2027-01-12", "meal": "lunch", "slot_id": strconv.FormatInt(a.lunch, 10)}, conflict("error.plate.cell_unavailable"))
	require.NoError(t, avail.SetDefaults(ctx, nil))
	_, err = a.db.Exec("UPDATE time_slots SET active=0 WHERE id=?", a.dinner)
	require.NoError(t, err)
	require.Equal(t, dinner, conflict("error.template.slot_inactive"))
	_, err = a.db.Exec("UPDATE time_slots SET active=1 WHERE id=?", a.dinner)
	require.NoError(t, err)
	_, err = a.db.Exec("DELETE FROM foods WHERE id=?", a.chili)
	require.NoError(t, err)
	require.Equal(t, map[string]any{"food_id": strconv.FormatInt(a.chili, 10)}, conflict("error.template.food_missing"))
}

func TestWeekTemplateHTTP_Undo(t *testing.T) {
	a := newPlanAPI(t)
	plates, _ := templateRouter(a)
	ctx := t.Context()
	source, _ := templatePlate(a, "2027-01-04", a.dinner, a.chili)
	_, ahead := templatePlate(a, "2027-01-06", a.lunch, a.chili)
	_, err := plates.MoveCook(ctx, ahead, plate.CellKey{Date: time.Date(2027, 1, 5, 0, 0, 0, 0, time.UTC), SlotID: a.dinner})
	require.NoError(t, err)
	templateRequest(a, "POST", templatesPath, saveTemplate, 201)
	templateRequest(a, "DELETE", fmt.Sprintf("/api/plates/%d", source), "", 200)
	_, batch := templatePlate(a, "2027-01-11", a.dinner, a.curry)
	start := time.Date(2027, 1, 11, 0, 0, 0, 0, time.UTC)
	_, err = plates.AddLeftovers(ctx, batch, []plate.CellKey{{Date: start.AddDate(0, 0, 1), SlotID: a.lunch}})
	require.NoError(t, err)
	_, shared := templatePlate(a, "2027-01-17", a.dinner, a.curry)
	_, err = plates.AddLeftovers(ctx, shared, []plate.CellKey{{Date: start.AddDate(0, 0, 7), SlotID: a.lunch}})
	require.NoError(t, err)

	out := templateRequest(a, "POST", templatesPath+"/1/apply", applyTemplate, 200)
	for _, key := range []string{"skipped_occupied", "skipped_unavailable", "skipped_no_slot", "created_overrides", "skipped_overrides"} {
		require.Equal(t, []any{}, out[key])
	}
	ids := out["created_plate_ids"].([]any)
	require.Len(t, ids, 2)
	week := func() []plate.Plate {
		t.Helper()
		rows, err := plates.Range(ctx, start, start.AddDate(0, 0, 6))
		require.NoError(t, err)
		return rows
	}
	replacement := week()
	require.Len(t, replacement, 2)
	require.Equal(t, a.chili, replacement[0].Components[0].FoodID)
	require.Equal(t, 2.0, replacement[0].Eaters)
	require.Nil(t, replacement[0].Note)
	newBatch, err := plates.Session(ctx, *replacement[1].Components[0].CookSessionID)
	require.NoError(t, err)
	require.Equal(t, plate.CellKey{Date: start.AddDate(0, 0, 1), SlotID: a.dinner}, newBatch.CookCell())
	// Use only the HTTP response and the existing Copy week Undo endpoints.
	for _, id := range ids {
		templateRequest(a, "DELETE", fmt.Sprintf("/api/plates/%.0f", id), "", 200)
	}
	removed, err := json.Marshal(out["removed"])
	require.NoError(t, err)
	templateRequest(a, "POST", "/api/plan/restore", string(removed), 200)
	old := week()
	require.Len(t, old, 3)
	require.Equal(t, "2027-01-11", old[0].DateString())
	require.Equal(t, "2027-01-12", old[1].DateString())
	require.Equal(t, "2027-01-17", old[2].DateString())
	require.Equal(t, 3.0, old[0].Eaters)
	require.Equal(t, "old note", *old[0].Note)
	require.Equal(t, plate.StateConfirmed, old[0].State)
	require.Equal(t, a.curry, old[0].Components[0].FoodID)
	require.Equal(t, old[0].Components[0].CookSessionID, old[1].Components[0].CookSessionID)
	restored, err := plates.Session(ctx, *old[0].Components[0].CookSessionID)
	require.NoError(t, err)
	require.Equal(t, 5.0, restored.Portions)
	require.Equal(t, shared, *old[2].Components[0].CookSessionID)
	survived, err := plates.Session(ctx, shared)
	require.NoError(t, err)
	require.Len(t, survived.Links, 2)
	require.Equal(t, old[2].Cell(), survived.CookCell())
	require.Equal(t, 5.0, survived.Portions)
}
