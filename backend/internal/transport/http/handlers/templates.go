package handlers

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"time"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/template"
)

type TemplateHandler struct{ svc *template.Service }

func NewTemplateHandler(svc *template.Service) *TemplateHandler {
	return &TemplateHandler{svc: svc}
}

func templateBody(w http.ResponseWriter, r *http.Request, dest any) bool {
	d := json.NewDecoder(r.Body)
	d.DisallowUnknownFields()
	if d.Decode(dest) != nil || !errors.Is(d.Decode(new(any)), io.EOF) {
		writeError(w, http.StatusBadRequest, "error.invalid_body")
		return false
	}
	return true
}

func writeTemplateError(w http.ResponseWriter, err error) {
	var cell *template.CellConflict
	var food *template.MissingFood
	switch {
	case errors.Is(err, template.ErrEmptyWeek):
		writeError(w, http.StatusBadRequest, "error.template.empty_week")
	case errors.As(err, &food):
		writeErrorParams(w, http.StatusConflict, "error.template.food_missing", map[string]string{
			"food_id": strconv.FormatInt(food.ID, 10),
		})
	case errors.As(err, &cell):
		key := "error.plate.cell_unavailable"
		if errors.Is(err, domain.ErrSlotInactive) {
			key = "error.template.slot_inactive"
		}
		writeErrorParams(w, http.StatusConflict, key, map[string]string{
			"date": cell.Date.Format(time.DateOnly), "day": cell.Date.Weekday().String(),
			"slot_id": strconv.FormatInt(cell.SlotID, 10), "meal": cell.Meal,
		})
	default:
		status, key := toHTTPFor(w, err, "template")
		writeError(w, status, key)
	}
}

func (h *TemplateHandler) Save(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Name        string `json:"name"`
		SourceStart string `json:"source_start"`
	}
	if !templateBody(w, r, &req) {
		return
	}
	start, err := time.Parse(time.DateOnly, req.SourceStart)
	if err != nil {
		writeError(w, http.StatusBadRequest, "error.invalid_date")
		return
	}
	summary, err := h.svc.Save(r.Context(), req.Name, start)
	if err != nil {
		writeTemplateError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, summary)
}

func (h *TemplateHandler) List(w http.ResponseWriter, r *http.Request) {
	list, err := h.svc.List(r.Context())
	if err != nil {
		writeTemplateError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}

func (h *TemplateHandler) Rename(w http.ResponseWriter, r *http.Request) {
	id, ok := parsePresetID(w, r)
	if !ok {
		return
	}
	var req struct {
		Name string `json:"name"`
	}
	if !templateBody(w, r, &req) {
		return
	}
	summary, err := h.svc.Rename(r.Context(), id, req.Name)
	if err != nil {
		writeTemplateError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, summary)
}

func (h *TemplateHandler) Delete(w http.ResponseWriter, r *http.Request) {
	id, ok := parsePresetID(w, r)
	if !ok {
		return
	}
	if err := h.svc.Delete(r.Context(), id); err != nil {
		writeTemplateError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *TemplateHandler) Apply(w http.ResponseWriter, r *http.Request) {
	id, ok := parsePresetID(w, r)
	if !ok {
		return
	}
	var req struct {
		TargetStart string `json:"target_start"`
		Confirm     bool   `json:"confirm"`
	}
	if !templateBody(w, r, &req) {
		return
	}
	start, err := time.Parse(time.DateOnly, req.TargetStart)
	if err != nil {
		writeError(w, http.StatusBadRequest, "error.invalid_date")
		return
	}
	result, err := h.svc.Apply(r.Context(), id, start, req.Confirm)
	if err != nil {
		writeTemplateError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, toApplyResponse(result))
}
