package food

import (
	"context"
	"fmt"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/units"
)

// PortionLookup supplies recorded weights and the food name for estimates.
type PortionLookup interface {
	ListPortions(ctx context.Context, foodID int64) ([]Portion, error)
	Get(ctx context.Context, foodID int64) (*Food, error)
}

// ResolveGrams resolves (amount, unit) into grams for a leaf food using the
// shared layered fallback chain:
//
//  1. Food-specific portion override (FDC/OFF-sourced or user-added) — exact.
//  2. For volume, a recorded density, then an estimate by food name.
//  3. Universal default (mass direct, volume water-density) — exact for mass,
//     approximate for volume.
//  4. Manual grams (only when caller passed an explicit manualGrams > 0) —
//     used for count/unknown units that didn't match a portion.
//
// Returns the resolved grams and the matching GramsSource* label. Bare mass
// units (g/kg/mg/oz/lb) skip the portion lookup since they're already exact.
//
// Callers must validate that foodID refers to a leaf food before calling —
// composed foods don't carry their own portion table and have no leaf-style
// quantity on a plate.
func ResolveGrams(
	ctx context.Context,
	portions PortionLookup,
	foodID int64,
	amount float64,
	unit string,
	manualGrams float64,
) (grams float64, source string, err error) {
	normalized := units.Normalize(unit)
	if normalized == "" {
		return 0, "", fmt.Errorf("%w: unit required", domain.ErrInvalidInput)
	}

	// 1. Food-specific portion lookup (skip bare mass units — they're direct),
	// 2. and its density for another volume unit.
	def, known := units.LookupDefault(normalized)
	if !known || def.Kind != units.KindMass {
		ps, err := portions.ListPortions(ctx, foodID)
		if err != nil {
			return 0, "", fmt.Errorf("resolve food %d portions: %w", foodID, err)
		}
		for _, p := range ps {
			if units.Normalize(p.Unit) == normalized {
				return amount * p.Grams, GramsSourcePortion, nil
			}
		}
		if known && def.Kind == units.KindVolume {
			if density, ok := GramsPerML(ps, ""); ok {
				return amount * def.Grams * density, GramsSourcePortion, nil
			}
			f, err := portions.Get(ctx, foodID)
			if err != nil {
				return 0, "", fmt.Errorf("load food %d for its density: %w", foodID, err)
			}
			if density, ok := LineDensity(f.Name, ""); ok {
				return amount * def.Grams * density, GramsSourceEstimate, nil
			}
		}
	}

	// 3. Universal default.
	if known {
		g := amount * def.Grams
		switch {
		case def.Kind == units.KindMass && normalized == "g":
			return g, GramsSourceDirect, nil
		case def.Kind == units.KindMass:
			return g, GramsSourceDefault, nil
		default:
			return g, GramsSourceFallback, nil
		}
	}

	// 4. Manual fallback.
	if manualGrams > 0 {
		return manualGrams, GramsSourceManual, nil
	}

	if units.IsCount(normalized) {
		return 0, "", fmt.Errorf("%w: unit %q requires a portion or manual grams",
			domain.ErrInvalidInput, normalized)
	}
	return 0, "", fmt.Errorf("%w: unknown unit %q", domain.ErrInvalidInput, normalized)
}

// GramsPerML prefers the leaf's ml portion, then another volume portion.
// Pass an empty name to exclude estimates from the bundled table.
func GramsPerML(portions []Portion, name string) (float64, bool) {
	other := 0.0
	for _, p := range portions {
		unit := units.Normalize(p.Unit)
		if unit == "ml" {
			return p.Grams, true
		}
		if def, ok := units.LookupDefault(unit); ok && def.Kind == units.KindVolume && other == 0 {
			other = p.Grams / def.Grams
		}
	}
	if other > 0 {
		return other, true
	}
	return LineDensity(name, "")
}

// GramsPerML is the density of food id (see the function), 0 when it is a
// recipe or none is known.
func (s *Service) GramsPerML(ctx context.Context, id int64) (float64, error) {
	f, err := s.repo.Get(ctx, id)
	if err != nil {
		return 0, err
	}
	if f.Kind != KindLeaf {
		return 0, nil
	}
	ps, err := s.repo.ListPortions(ctx, id)
	if err != nil {
		return 0, fmt.Errorf("list portions of food %d: %w", id, err)
	}
	d, _ := GramsPerML(ps, f.Name)
	return d, nil
}
