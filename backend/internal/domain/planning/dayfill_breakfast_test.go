package planning_test

import (
	"slices"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/domain/availability"
	"github.com/jaltszeimer/plantry/backend/internal/domain/planning"
	"github.com/jaltszeimer/plantry/backend/internal/domain/slot"
)

// emptyBreakfastDay is emptyLunchDay with a planned breakfast: the day's one
// cooking time is dinner (its batch also feeds the next day), so breakfast and
// lunch before it have nothing to eat.
func emptyBreakfastDay() (planning.State, planning.Target, planning.Proposal) {
	s, _, p := emptyLunchDay()
	s.SlotKind = map[int64]slot.Kind{breakfast: slot.KindLight}
	b := cell(tue, breakfast)
	setMode(&s, b, availability.ModePlan)
	s.Plates = slices.DeleteFunc(s.Plates, func(pl planning.Plate) bool { return pl.Cell().Equal(b) })
	return s, targetCells(b, cell(tue, lunch), cell(tue, dinner)), p
}

// A day replan never leaves a planned breakfast empty either (H1): the
// back-to-back rule (h53) moved a day's cooking to dinner, and the e2e day
// regenerate left breakfast empty with only lunch filled.
func TestFillEmptyMeals_FillsAnEmptyBreakfast(t *testing.T) {
	t.Parallel()
	s, tgt, p := emptyBreakfastDay()
	coldFoods(&s)
	got, notes := planning.FillEmptyMeals(planning.ChooseInput{State: s, Target: tgt}, p, nil)
	_, ok := plateAt(got, tue, breakfast)
	assert.True(t, ok, "breakfast is filled")
	_, ok = plateAt(got, tue, lunch)
	assert.True(t, ok, "lunch is filled")
	require.Len(t, notes, 2)
	for _, v := range violations(check(s, tgt, got)) {
		assert.NotEqual(t, planning.CodeMissingPlate, v.Code)
		assert.NotEqual(t, planning.CodeTooManyCookOccasions, v.Code)
	}
}
