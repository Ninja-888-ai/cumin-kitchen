package plate_test

import (
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/adapters/sqlite"
	"github.com/jaltszeimer/plantry/backend/internal/domain/availability"
	"github.com/jaltszeimer/plantry/backend/internal/domain/food"
	"github.com/jaltszeimer/plantry/backend/internal/domain/plate"
	"github.com/jaltszeimer/plantry/backend/internal/domain/preset"
	"github.com/jaltszeimer/plantry/backend/internal/domain/shopping"
	"github.com/jaltszeimer/plantry/backend/internal/domain/slot"
)

// Leave Grams at zero so the recipe write path has to resolve the unit.
func cuminRecipe(e *env, name string, servings float64, ingredient int64, amount float64, unit string) *food.Food {
	e.t.Helper()
	role := food.RoleMain
	recipe := &food.Food{
		Kind: food.KindComposed, Name: name, Role: &role, ReferencePortions: &servings,
		Children: []food.FoodComponent{{ChildID: ingredient, Amount: amount, Unit: unit}},
	}
	require.NoError(e.t, food.NewService(sqlite.NewFoodRepo(e.db)).Create(e.ctx, recipe))
	return recipe
}

func cuminLines(e *env, start time.Time) []shopping.Item {
	e.t.Helper()
	shop := shopping.NewService(shopping.Deps{
		Source: sqlite.NewShoppingRepo(e.db), Foods: sqlite.NewFoodRepo(e.db),
		Settings: e.settings, Slots: sqlite.NewSlotRepo(e.db),
	})
	list, err := shop.List(e.ctx, start, start.AddDate(0, 0, 6))
	require.NoError(e.t, err)
	require.Len(e.t, list.Sections, 1)
	require.Len(e.t, list.Sections[0].Items, list.Count)
	return list.Sections[0].Items
}

func cuminShopping(e *env, start time.Time, ingredient int64, sessions ...int64) shopping.Item {
	e.t.Helper()
	lines := cuminLines(e, start)
	require.Len(e.t, lines, 1)
	item := lines[0]
	require.Equal(e.t, ingredient, item.FoodID)
	var used []int64
	for _, use := range item.UsedIn {
		require.NotNil(e.t, use.SessionID)
		used = append(used, *use.SessionID)
	}
	e.t.Logf("week of %s: sessions %v, total %.3f g, display %g %s",
		start.Format(time.DateOnly), used, item.TotalGrams, item.Display.Amount, item.Display.Unit)
	require.ElementsMatch(e.t, sessions, used)
	return item
}

func TestCuminStep2CopyWeek(t *testing.T) {
	e := newEnv(t)
	source := day(mon)
	target := source.AddDate(0, 0, 7)
	batch := cuminRecipe(e, "Rice chili", 4, e.rice, 300, "g")
	friday := cuminRecipe(e, "Rice curry", 2, e.rice, 150, "g")
	dinner := e.create(mon, e.dinner, f64(3), composed(batch.ID, 1))
	_, err := e.svc.AddLeftovers(e.ctx, sessionOf(dinner, 0), []plate.CellKey{cell(tue, e.lunch)})
	require.NoError(t, err)
	note := "Dinner out"
	_, _, err = e.avail.SetOverride(e.ctx, availability.OverrideInput{
		Date: day(wed), SlotID: e.dinner, Mode: availability.ModeNone, Note: &note,
	})
	require.NoError(t, err)
	e.create("2026-11-06", e.dinner, nil, composed(friday.ID, 1))

	// Re-read both directions of every link. Each view lists all its links,
	// including any that escaped the Monday-Sunday range.
	type week struct {
		plates        []plate.Plate
		batch, friday *plate.SessionView
		rice          shopping.Item
	}
	readWeek := func(start time.Time, fridayEaters float64) week {
		t.Helper()
		plates, err := e.svc.Range(e.ctx, start, start.AddDate(0, 0, 6))
		require.NoError(t, err)
		require.Len(t, plates, 3)
		for _, p := range plates {
			require.Len(t, p.Components, 1)
			require.NotNil(t, p.Components[0].CookSessionID)
			require.Equal(t, f64(1), p.Components[0].Portions)
		}
		cook, lunch, guests := &plates[0], &plates[1], &plates[2]
		require.Equal(t, plate.CellKey{Date: start, SlotID: e.dinner}, cook.Cell())
		require.Equal(t, plate.CellKey{Date: start.AddDate(0, 0, 1), SlotID: e.lunch}, lunch.Cell())
		require.Equal(t, plate.CellKey{Date: start.AddDate(0, 0, 4), SlotID: e.dinner}, guests.Cell())
		require.Equal(t, 3.0, cook.Eaters)
		require.Equal(t, 2.0, lunch.Eaters)
		require.Equal(t, fridayEaters, guests.Eaters)

		b := e.session(sessionOf(cook, 0))
		f := e.session(sessionOf(guests, 0))
		t.Logf("batch %d: %g portions, Friday %d: %g portions", b.ID, b.Portions, f.ID, f.Portions)
		require.Equal(t, batch.ID, b.FoodID)
		require.Equal(t, cook.Cell(), b.CookCell())
		require.Equal(t, b.ID, sessionOf(lunch, 0))
		require.Equal(t, 5.0, b.Portions)
		require.Len(t, b.Links, 2)
		require.Equal(t, friday.ID, f.FoodID)
		require.Equal(t, guests.Cell(), f.CookCell())
		require.Equal(t, fridayEaters, f.Portions)
		require.Len(t, f.Links, 1)
		for i, link := range []plate.Link{b.Links[0], b.Links[1], f.Links[0]} {
			p := plates[i]
			require.Equal(t, p.ID, link.PlateID)
			require.Equal(t, p.Components[0].ID, link.ComponentID)
			require.Equal(t, p.Cell(), link.Cell)
			require.Equal(t, p.Eaters, link.Portions)
		}
		require.Equal(t, plate.KindFresh, b.Links[0].Kind)
		require.Equal(t, plate.KindLeftover, b.Links[1].Kind)
		require.Equal(t, plate.KindFresh, f.Links[0].Kind)

		wednesday := start.AddDate(0, 0, 2)
		mode, err := e.avail.ModeAt(e.ctx, wednesday, e.dinner)
		require.NoError(t, err)
		gotNote, out, err := e.avail.NoneOverride(e.ctx, wednesday, e.dinner)
		require.NoError(t, err)
		t.Logf("%s dinner: mode=%s, none override=%t", wednesday.Format(time.DateOnly), mode, out)
		require.Equal(t, availability.ModeNone, mode)
		require.True(t, out)
		require.Equal(t, &note, gotNote)
		return week{plates, b, f, cuminShopping(e, start, e.rice, b.ID, f.ID)}
	}

	before := readWeek(source, 2)
	require.Equal(t, 525.0, before.rice.TotalGrams) // 5 × 75 g + 150 g

	foods := sqlite.NewFoodRepo(e.db)
	presets := preset.NewService(sqlite.NewPresetRepo(e.db), foods, e.svc, sqlite.NewTxRunner(e.db), foods, foods).
		WithSlots(slot.NewService(sqlite.NewSlotRepo(e.db))).
		WithAvailability(e.avail)
	result, err := presets.CopyWeek(e.ctx, preset.CopyWeekRequest{SourceStart: source, TargetStart: target})
	require.NoError(t, err)
	require.Equal(t, before, readWeek(source, 2), "copy changed the source week")
	require.Empty(t, result.SkippedOverrides)
	require.Equal(t, []plate.CellKey{{Date: target.AddDate(0, 0, 2), SlotID: e.dinner}}, result.CreatedOverrides)
	copied := readWeek(target, 2)
	require.Equal(t, before.rice.TotalGrams, copied.rice.TotalGrams)
	sourceIDs := []int64{before.batch.ID, before.friday.ID}
	require.NotContains(t, sourceIDs, copied.batch.ID)
	require.NotContains(t, sourceIDs, copied.friday.ID)
	require.NotEqual(t, copied.batch.ID, copied.friday.ID)
	require.ElementsMatch(t, result.CreatedPlateIDs, []int64{copied.plates[0].ID, copied.plates[1].ID, copied.plates[2].ID})

	_, err = e.svc.UpdateMeal(e.ctx, copied.plates[2].ID, plate.PlatePatch{Eaters: f64(4)})
	require.NoError(t, err)
	require.Equal(t, before, readWeek(source, 2), "Friday guests changed the source week")
	after := readWeek(target, 4)
	require.Equal(t, copied.plates[:2], after.plates[:2])
	require.Equal(t, copied.batch, after.batch)
	require.Equal(t, copied.friday.ID, after.friday.ID)
	require.Equal(t, copied.plates[2].ID, after.plates[2].ID)
	require.Equal(t, 150.0, after.rice.TotalGrams-copied.rice.TotalGrams)
}

func TestCuminStep2ShoppingUnits(t *testing.T) {
	e := newEnv(t)
	foods := food.NewService(sqlite.NewFoodRepo(e.db))
	teff := &food.Food{Kind: food.KindLeaf, Name: "Teff"}
	require.NoError(t, foods.Create(e.ctx, teff))
	portions, err := foods.ListPortions(e.ctx, teff.ID)
	require.NoError(t, err)
	require.Empty(t, portions, "no food-specific cup weight or ml density")
	density, err := foods.GramsPerML(e.ctx, teff.ID)
	require.NoError(t, err)
	require.Zero(t, density)

	// Two eaters cook each two-serving recipe once, with no scaling.
	cook := func(date, name string, amount float64, unit string, wantGrams float64, wantSource string) int64 {
		t.Helper()
		recipe := cuminRecipe(e, name, 2, teff.ID, amount, unit)
		ch := recipe.Children[0]
		t.Logf("%g %s resolved to %.3f g, grams_source=%q", amount, unit, ch.Grams, ch.GramsSource)
		require.InDelta(t, wantGrams, ch.Grams, 1e-6)
		require.Equal(t, wantSource, ch.GramsSource)

		saved, err := foods.Get(e.ctx, recipe.ID)
		require.NoError(t, err)
		require.Len(t, saved.Children, 1)
		line := saved.Children[0]
		t.Logf("reloaded %g %s: %.3f g, grams_source=%q", line.Amount, line.Unit, line.Grams, line.GramsSource)
		require.Equal(t, amount, line.Amount)
		require.Equal(t, unit, line.Unit)
		require.InDelta(t, wantGrams, line.Grams, 1e-6)
		require.Equal(t, wantSource, line.GramsSource)
		p := e.create(date, e.dinner, nil, composed(recipe.ID, 1))
		require.Equal(t, 2.0, p.Eaters)
		return sessionOf(p, 0)
	}

	pound := cook(mon, "Teff pilaf", 1, "lb", 453.592, food.GramsSourceDefault)
	metric := cook(tue, "Teff stew", 100, "g", 100, food.GramsSourceDirect)
	mass := cuminShopping(e, day(mon), teff.ID, pound, metric)
	require.InDelta(t, 553.592, mass.TotalGrams, 1e-6)
	require.Equal(t, "g", mass.Display.Unit)
	require.Equal(t, 555.0, mass.Display.Amount) // rounded after aggregation

	cup := cook(wed, "Teff porridge", 1, "cup", 240, food.GramsSourceFallback)
	lines := cuminLines(e, day(mon))
	require.Len(t, lines, 2)
	require.Equal(t, mass, lines[0], "the estimate changes neither the weight nor its sessions")
	volume := lines[1]
	require.NotEqual(t, mass.LineID, volume.LineID)
	require.Equal(t, teff.ID, volume.FoodID)
	require.Equal(t, "cup", volume.Display.Unit)
	require.Equal(t, 1.0, volume.Display.Amount)
	require.Zero(t, volume.TotalGrams)
	require.Len(t, volume.UsedIn, 1)
	require.Equal(t, &cup, volume.UsedIn[0].SessionID)
}

func TestCuminShoppingSourcesAfterReload(t *testing.T) {
	e := newEnv(t)
	foods := food.NewService(sqlite.NewFoodRepo(e.db))
	unit := "cup"
	e.create(mon, e.lunch, f64(2), plate.PlateComponent{FoodID: e.rice, Amount: f64(0.5), Unit: &unit})
	// A portion added later must not retroactively turn an estimate into a weight.
	require.NoError(t, foods.UpsertPortion(e.ctx, &food.Portion{FoodID: e.rice, Unit: unit, Grams: 160}))
	recipe := cuminRecipe(e, "Rice pudding", 2, e.rice, 1, unit)
	e.create(tue, e.dinner, f64(2), composed(recipe.ID, 1))
	e.create(wed, e.lunch, f64(1), plate.PlateComponent{FoodID: e.rice, Amount: f64(0.5), Unit: &unit})
	e.create(wed, e.dinner, f64(1), grams(e.rice, 10))
	lines := cuminLines(e, day(mon))
	require.Len(t, lines, 2)
	require.Equal(t, 250.0, lines[0].TotalGrams)
	require.Len(t, lines[0].UsedIn, 3)
	require.Equal(t, "cup", lines[1].Display.Unit)
	require.Equal(t, 1.0, lines[1].Display.Amount)
	require.Len(t, lines[1].UsedIn, 1)
	require.Nil(t, lines[1].UsedIn[0].SessionID)
	require.Equal(t, day(mon), lines[1].UsedIn[0].Date)
}

func TestCuminGratedCheeseEstimateStaysOffWeightLine(t *testing.T) {
	e := newEnv(t)
	foods := sqlite.NewFoodRepo(e.db)
	cheese := &food.Food{Kind: food.KindLeaf, Name: "grated cheese", Kcal100g: f64(400)}
	require.NoError(t, food.NewService(foods).Create(e.ctx, cheese))
	recipe := cuminRecipe(e, "Cheese topping", 2, cheese.ID, 1, "cup")
	require.InDelta(t, 100.8, recipe.Children[0].Grams, 1e-6)
	require.Equal(t, food.GramsSourceEstimate, recipe.Children[0].GramsSource)
	macros, err := food.NewNutritionResolver(foods).PerPortion(e.ctx, recipe.ID)
	require.NoError(t, err)
	require.InDelta(t, 201.6, macros.Kcal, 1e-6)

	e.create(mon, e.dinner, f64(2), composed(recipe.ID, 1))
	e.create(tue, e.lunch, f64(1), grams(cheese.ID, 50))
	lines := cuminLines(e, day(mon))
	require.Len(t, lines, 2)
	require.Equal(t, 50.0, lines[0].TotalGrams)
	require.Equal(t, "cup", lines[1].Display.Unit)
	require.Equal(t, 1.0, lines[1].Display.Amount)
	require.Zero(t, lines[1].TotalGrams)
}

func TestCuminNestedCupKeepsNutritionAndScales(t *testing.T) {
	e := newEnv(t)
	foods := sqlite.NewFoodRepo(e.db)
	flour := &food.Food{Kind: food.KindLeaf, Name: "Flour", Kcal100g: f64(350)}
	require.NoError(t, food.NewService(foods).Create(e.ctx, flour))
	mix := cuminRecipe(e, "Flour mix", 1, flour.ID, 1, "cup")
	// Half of the estimated 127.2 g batch, shared by two eaters.
	bread := cuminRecipe(e, "Bread", 2, mix.ID, 63.6, "g")
	macros, err := food.NewNutritionResolver(foods).PerPortion(e.ctx, bread.ID)
	require.NoError(t, err)
	require.InDelta(t, 111.3, macros.Kcal, 1e-6)
	p := e.create(mon, e.dinner, f64(2), composed(bread.ID, 1))
	item := cuminShopping(e, day(mon), flour.ID, sessionOf(p, 0))
	require.Equal(t, "cup", item.Display.Unit)
	require.Equal(t, 0.5, item.Display.Amount)
	require.Zero(t, item.TotalGrams)
}
