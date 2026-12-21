package template

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/plate"
	"github.com/jaltszeimer/plantry/backend/internal/domain/slot"
	"github.com/jaltszeimer/plantry/backend/internal/domain/window"
)

// Meals is the stored document. CopySnapshot only emits local session refs.
// Keep an explicit allowlist for plates and batches: neither is an Undo record.
type Meals struct {
	Version int     `json:"version"`
	Plates  []Meal  `json:"plates"`
	Batches []Batch `json:"batches"`
}

type Meal struct {
	Day        int                       `json:"day"`
	SlotID     int64                     `json:"slot_id"`
	Components []plate.SnapshotComponent `json:"components"`
}

type Batch struct {
	Ref    string `json:"ref"`
	FoodID int64  `json:"food_id"`
	Day    int    `json:"cook_day"`
	SlotID int64  `json:"cook_slot_id"`
}

func capture(start time.Time, snap plate.PlanSnapshot) Meals {
	days := make(map[string]int, window.Length)
	for i := range window.Length {
		days[start.AddDate(0, 0, i).Format(time.DateOnly)] = i
	}
	m := Meals{Version: 1, Batches: []Batch{}}
	for _, p := range snap.Plates {
		m.Plates = append(m.Plates, Meal{Day: days[p.Date], SlotID: p.SlotID, Components: p.Components})
	}
	for _, b := range snap.Sessions {
		m.Batches = append(m.Batches, Batch{Ref: b.Ref, FoodID: b.FoodID, Day: days[b.CookDate], SlotID: b.CookSlotID})
	}
	return m
}

func (s *Service) prepare(ctx context.Context, start time.Time, m Meals) (plate.PlanSnapshot, error) {
	var snap plate.PlanSnapshot
	if m.Version != 1 || len(m.Plates) == 0 {
		return snap, errors.New("unsupported or empty week template")
	}
	eaters, err := s.d.Profile.HouseholdPortions(ctx)
	if err != nil {
		return snap, err
	}
	all, err := s.d.Slots.List(ctx, false)
	if err != nil {
		return snap, err
	}
	slots := make(map[int64]slot.TimeSlot, len(all))
	for _, sl := range all {
		slots[sl.ID] = sl
	}
	// A cook-ahead cell can have no plate of its own. Check it explicitly.
	dateFor := func(day int, id int64) (string, error) {
		if day < 0 || day >= window.Length {
			return "", fmt.Errorf("invalid template day %d", day)
		}
		date := start.AddDate(0, 0, day)
		sl := slots[id]
		meal := strings.TrimPrefix(sl.NameKey, "slot.")
		if meal == "" {
			meal = fmt.Sprintf("slot %d", id)
		}
		cell := plate.CellKey{Date: date, SlotID: id}
		if !sl.Active {
			return "", &CellConflict{cell, meal, domain.ErrSlotInactive}
		}
		mode, err := s.d.Cells.CellMode(ctx, date, id)
		if err != nil {
			return "", err
		}
		if mode == plate.CellNone {
			return "", &CellConflict{cell, meal, domain.ErrCellUnavailable}
		}
		return date.Format(time.DateOnly), nil
	}
	portions := map[string]float64{}
	seen := map[int64]bool{}
	for _, p := range m.Plates {
		date, err := dateFor(p.Day, p.SlotID)
		if err != nil {
			return snap, err
		}
		for _, c := range p.Components {
			if !seen[c.FoodID] {
				ok, err := s.d.Foods.Exists(ctx, c.FoodID)
				if err != nil {
					return snap, err
				}
				if !ok {
					return snap, &MissingFood{ID: c.FoodID}
				}
				seen[c.FoodID] = true
			}
			if c.Session != nil {
				if c.Session.ID != 0 || c.Portions == nil {
					return snap, errors.New("invalid template batch link")
				}
				portions[c.Session.Ref] += *c.Portions
			}
		}
		snap.Plates = append(snap.Plates, plate.SnapshotPlate{
			Date: date, SlotID: p.SlotID, Eaters: eaters, Components: p.Components,
		})
	}
	for _, b := range m.Batches {
		date, err := dateFor(b.Day, b.SlotID)
		if err != nil {
			return snap, err
		}
		snap.Sessions = append(snap.Sessions, plate.SnapshotSession{
			Ref: b.Ref, FoodID: b.FoodID, CookDate: date, CookSlotID: b.SlotID, Portions: portions[b.Ref] * eaters,
		})
	}
	return snap, nil
}
