package planning_test

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/domain/availability"
	"github.com/jaltszeimer/plantry/backend/internal/domain/planning"
	"github.com/jaltszeimer/plantry/backend/internal/domain/plate"
	"github.com/jaltszeimer/plantry/backend/internal/domain/slot"
)

// cuminState is the batch cooker as Cumin Kitchen plans: breakfast is a light
// slot eaten outside the plan (No plate every day), lunch and dinner are
// planned, one cooking a day.
func cuminState() planning.State {
	s := batchCooker()
	s.SlotKind = map[int64]slot.Kind{breakfast: slot.KindLight, lunch: slot.KindMeal, dinner: slot.KindMeal}
	var plates []planning.Plate
	for _, p := range s.Plates {
		if p.SlotID != breakfast {
			plates = append(plates, p)
		}
	}
	s.Plates = plates
	for _, d := range s.Window.Days() {
		setMode(&s, cell(d.Format("2006-01-02"), breakfast), availability.ModeNone)
	}
	return s
}

func TestBackToBacks_FindsMealsInARow(t *testing.T) {
	s := cuminState()
	s.Plates = []planning.Plate{
		persisted(1, sat, lunch, false, 101, 0),
		persisted(2, sat, dinner, false, 101, 0), // lunch then dinner
		persisted(3, sun, lunch, false, 101, 0),  // dinner then the next lunch
		persisted(4, sun, dinner, false, 102, 0),
		persisted(5, mon, lunch, false, 103, 0),
		persisted(6, mon, dinner, false, 102, 0), // a later dinner: allowed
	}
	got := planning.BackToBacks(s, windowTarget(s))
	require.Len(t, got, 2)
	assert.Equal(t, day(sat), got[0].Date)
	assert.Equal(t, dinner, got[0].SlotID)
	assert.Equal(t, day(sun), got[1].Date)
	assert.Equal(t, lunch, got[1].SlotID)
	assert.Equal(t, int64(101), got[1].FoodID)
}

func TestBackToBacks_VariantGroupIsOneDish(t *testing.T) {
	s := cuminState()
	a, b := s.Foods[101], s.Foods[102]
	a.VariantGroup, b.VariantGroup = 9, 9
	s.Foods[101], s.Foods[102] = a, b
	s.Plates = []planning.Plate{
		persisted(1, mon, dinner, false, 101, 0),
		persisted(2, tue, lunch, false, 102, 0),
	}
	got := planning.BackToBacks(s, windowTarget(s))
	require.Len(t, got, 1)
	assert.Equal(t, day(tue), got[0].Date)
}

// A routine or No-plate breakfast is no meal: the dinner before and the lunch
// after it are meals in a row.
func TestBackToBacks_SkipsBreakfastOutsideThePlan(t *testing.T) {
	s := cuminState()
	s.Plates = []planning.Plate{
		persisted(1, mon, dinner, false, 104, 0),
		persisted(2, tue, lunch, false, 104, 0),
	}
	assert.Len(t, planning.BackToBacks(s, windowTarget(s)), 1)
}

// The week's first day cooks once for two meals, so its dinner repeats its
// lunch; that is the only repeat: the batch does not run on into the next
// lunch, and no other meal follows a meal of the same dish.
func TestHeuristic_NoBackToBackAfterTheFirstDay(t *testing.T) {
	s := cuminState()
	tgt := windowTarget(s)
	p := choose(t, planning.ChooseInput{State: s, Target: tgt})
	m := planning.Merge(s, tgt, p)
	assert.Empty(t, violations(planning.Check(m, tgt)))
	sc := planning.ComputeScore(m, tgt, planning.Check(m, tgt), 0)
	assert.InDelta(t, 1.0, sc.Coverage, 1e-9, "every lunch and dinner is planned")
	got := planning.BackToBacks(m, tgt)
	require.Len(t, got, 1)
	assert.Equal(t, day(sat), got[0].Date)
	assert.Equal(t, dinner, got[0].SlotID)
}

// With a batch from the week before that is not Friday's dinner, the first
// lunch eats it and the week has no repeat at all.
func TestHeuristic_NoBackToBackWithLeftoversFromTheWeekBefore(t *testing.T) {
	s := cuminState()
	s.Foods[chili] = recipe(chili, "Chili", "main", "omnivore", 600)
	s.Foods[curry] = recipe(curry, "Curry", "main", "vegan", 500)
	s.Sessions = []planning.Session{
		persistedSession(7, chili, "2026-11-05", dinner, 3, true), // Thursday: 2 left
		persistedSession(8, curry, "2026-11-06", dinner, 1, true), // Friday: none left
	}
	s.Plates = append(s.Plates,
		persisted(70, "2026-11-05", dinner, true, chili, 7),
		persisted(80, "2026-11-06", dinner, true, curry, 8))
	tgt := windowTarget(s)
	p := choose(t, planning.ChooseInput{State: s, Target: tgt})
	m := planning.Merge(s, tgt, p)
	assert.Empty(t, violations(planning.Check(m, tgt)))
	assert.Empty(t, planning.BackToBacks(m, tgt))
	assert.Equal(t, int64(7), p.Plates[0].Components[0].SessionID, "Saturday lunch eats Thursday's chili")
}

// The saved plan's note names a repeat that is left (the first day).
func TestSavedNotes_NameBackToBack(t *testing.T) {
	s := cuminState()
	tgt := windowTarget(s)
	p := choose(t, planning.ChooseInput{State: s, Target: tgt})
	notes := planning.SavedPlanNotesForTest(planning.ChooseInput{State: s, Target: tgt}, p)
	// The test state has no slot names, so the note says "slot 1" and "slot 2".
	assert.Contains(t, notes, "Saturday: slot 1 and slot 2 are both")
	assert.NotContains(t, notes, "Sunday")
}

// A one-day re-plan whose lunch and dinner are two variants of one dish
// names the repeat (shortRunSameDish compares recipes, not dishes).
func TestSavedNotes_ShortRunNamesVariantRepeat(t *testing.T) {
	s := cuminState()
	a, b := s.Foods[101], s.Foods[102]
	a.VariantGroup, b.VariantGroup = 9, 9
	s.Foods[101], s.Foods[102] = a, b
	s.Plates = []planning.Plate{
		persisted(1, mon, lunch, false, 101, 0),
		persisted(2, mon, dinner, false, 102, 0),
	}
	tgt := targetCells(plate.CellKey{Date: day(mon), SlotID: lunch}, plate.CellKey{Date: day(mon), SlotID: dinner})
	notes := planning.SavedPlanNotesForTest(planning.ChooseInput{State: s, Target: tgt}, planning.Proposal{})
	assert.Equal(t, 1, strings.Count(notes, "Monday: slot 1 and slot 2 are both"), notes)
}

// A meal where nothing can be cooked (every recipe over the time
// allowance with the Chef on) eats the spare portion of the dinner before
// rather than staying empty: an empty meal weighs more than a repeat.
func TestHeuristic_UncookableMealEatsTheLeftover(t *testing.T) {
	s := cuminState()
	s.Settings.ChefOn = true
	s.Profile.MinutesWeekday, s.Profile.MinutesWeekend = 1, 1
	for id, f := range s.Foods {
		f.Minutes = 30
		s.Foods[id] = f
	}
	s.Plates = []planning.Plate{persisted(1, sun, dinner, true, 101, 50)}
	s.Sessions = []planning.Session{persistedSession(50, 101, sun, dinner, 2, true)}
	tgt := targetCells(plate.CellKey{Date: day(mon), SlotID: lunch})
	p := choose(t, planning.ChooseInput{State: s, Target: tgt})
	require.Len(t, p.Plates, 1)
	assert.Equal(t, int64(101), p.Plates[0].Components[0].FoodID)
	assert.Empty(t, violations(check(s, tgt, p)))
}
