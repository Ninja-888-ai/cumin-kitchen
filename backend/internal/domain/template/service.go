// Package template saves reusable weeks of meals without attendance or availability.
package template

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/food"
	"github.com/jaltszeimer/plantry/backend/internal/domain/plate"
	"github.com/jaltszeimer/plantry/backend/internal/domain/preset"
	"github.com/jaltszeimer/plantry/backend/internal/domain/settings"
	"github.com/jaltszeimer/plantry/backend/internal/domain/window"
)

type Summary struct {
	ID        int64  `json:"id"`
	Name      string `json:"name"`
	MealCount int    `json:"meal_count"`
}

type Repository interface {
	Create(ctx context.Context, name string, meals Meals) (int64, error)
	List(ctx context.Context) ([]Summary, error)
	Get(ctx context.Context, id int64) (Meals, error)
	Rename(ctx context.Context, id int64, name string) (Summary, error)
	Delete(ctx context.Context, id int64) error
}

type Plates interface {
	preset.PlateService
	ClearRange(ctx context.Context, from, to time.Time, slotID int64) (plate.PlanSnapshot, error)
}

type Deps struct {
	Repo     Repository
	Tx       domain.Transactor
	Plates   Plates
	Profile  plate.ProfileReader
	Settings plate.SettingsReader
	Slots    preset.SlotLister
	Cells    plate.CellChecker
	Foods    food.ChildExistsChecker
}

type Service struct{ d Deps }

func NewService(d Deps) *Service { return &Service{d: d} }

var ErrEmptyWeek = errors.New("week has no meals")

func (s *Service) checkStart(ctx context.Context, start time.Time) error {
	day, err := plate.IntSetting(ctx, s.d.Settings, settings.KeyPlanShoppingDay)
	if err != nil {
		return err
	}
	if start.IsZero() || !window.IsStart(start, day) || start.AddDate(0, 0, window.Length-1).Year() > 9999 {
		return domain.ErrInvalidPlanStart
	}
	return nil
}

func (s *Service) Save(ctx context.Context, name string, start time.Time) (Summary, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return Summary{}, domain.ErrInvalidInput
	}
	var result Summary
	err := s.d.Tx.InTx(ctx, func(ctx context.Context) error {
		if err := s.checkStart(ctx, start); err != nil {
			return err
		}
		snap, _, err := preset.WeekSnapshot(ctx, s.d.Plates, start, 0, nil)
		if err != nil {
			return err
		}
		if len(snap.Plates) == 0 {
			return ErrEmptyWeek
		}
		id, err := s.d.Repo.Create(ctx, name, capture(start, snap))
		if err != nil {
			return err
		}
		result = Summary{ID: id, Name: name, MealCount: len(snap.Plates)}
		return nil
	})
	return result, err
}

func (s *Service) List(ctx context.Context) ([]Summary, error) {
	return s.d.Repo.List(ctx)
}

func (s *Service) Rename(ctx context.Context, id int64, name string) (Summary, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return Summary{}, domain.ErrInvalidInput
	}
	return s.d.Repo.Rename(ctx, id, name)
}

func (s *Service) Delete(ctx context.Context, id int64) error {
	return s.d.Repo.Delete(ctx, id)
}

// Apply clears even cells left blank in the template. Both plate calls join
// this transaction, so a placement failure rolls back the entire removal.
func (s *Service) Apply(ctx context.Context, id int64, start time.Time, confirm bool) (*preset.ApplyResult, error) {
	if !confirm {
		return nil, domain.ErrInvalidInput
	}
	var result *preset.ApplyResult
	err := s.d.Tx.InTx(ctx, func(ctx context.Context) error {
		if err := s.checkStart(ctx, start); err != nil {
			return err
		}
		meals, err := s.d.Repo.Get(ctx, id)
		if err != nil {
			return err
		}
		snap, err := s.prepare(ctx, start, meals)
		if err != nil {
			return err
		}
		removed, err := s.d.Plates.ClearRange(ctx, start, start.AddDate(0, 0, window.Length-1), 0)
		if err != nil {
			return err
		}
		out, err := s.d.Plates.Apply(ctx, snap, plate.ApplyOptions{OnConflict: plate.ConflictFail})
		if err != nil {
			return err
		}
		result = &preset.ApplyResult{CreatedPlateIDs: out.PlateIDs, Removed: removed}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return result, nil
}

type CellConflict struct {
	plate.CellKey
	Meal  string
	Cause error
}

func (e *CellConflict) Error() string {
	return fmt.Sprintf("%s %s: %v", e.Date.Format("Monday 2006-01-02"), e.Meal, e.Cause)
}

func (e *CellConflict) Unwrap() error { return e.Cause }

type MissingFood struct{ ID int64 }

func (e *MissingFood) Error() string { return fmt.Sprintf("missing food %d", e.ID) }
