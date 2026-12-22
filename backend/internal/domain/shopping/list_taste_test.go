package shopping_test

import (
	"context"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/domain/food"
	"github.com/jaltszeimer/plantry/backend/internal/domain/plate"
	"github.com/jaltszeimer/plantry/backend/internal/domain/shopping"
	"github.com/jaltszeimer/plantry/backend/internal/domain/units"
)

const (
	garlicID = 20
	pastaID  = 3
)

// tasteFoods: the chili takes garlic to taste, the pasta takes it with an
// amount given by the case.
func tasteFoods(pastaGarlic ...food.FoodComponent) *fakeFoods {
	f := ac1Foods()
	f.foods[garlicID] = &food.Food{ID: garlicID, Kind: food.KindLeaf, Name: "Garlic"}
	f.foods[pastaID] = &food.Food{ID: pastaID, Kind: food.KindComposed, Name: "Pasta", ReferencePortions: ptr(2.0)}
	f.children[chiliID] = append(f.children[chiliID],
		food.FoodComponent{ChildID: garlicID, ChildKind: food.KindLeaf, ToTaste: true})
	f.children[pastaID] = pastaGarlic
	return f
}

func pastaSession(id int64) plate.CookSession {
	return plate.CookSession{ID: id, FoodID: pastaID, CookDate: day("2026-11-02"), CookSlotID: dinner, Portions: 2}
}

func garlicLines(t *testing.T, l *shopping.List) []shopping.Item {
	t.Helper()
	var out []shopping.Item
	for _, s := range l.Sections {
		for _, it := range s.Items {
			if it.FoodID == garlicID {
				out = append(out, it)
			}
		}
	}
	return out
}

func usedInFoods(it shopping.Item) []string {
	var names []string
	for _, u := range it.UsedIn {
		names = append(names, u.FoodName)
	}
	return names
}

func TestList_ToTasteFoldsIntoAmountLine(t *testing.T) {
	foods := tasteFoods(food.FoodComponent{ChildID: garlicID, ChildKind: food.KindLeaf, Amount: 4, Unit: "clove", Grams: 12})
	src := &fakeSource{sessions: []plate.CookSession{chiliSession(7, 4), pastaSession(8)}}
	l, err := newSvc(src, foods).List(context.Background(), day("2026-10-31"), day("2026-11-06"))
	require.NoError(t, err)

	lines := garlicLines(t, l)
	require.Len(t, lines, 1)
	g := lines[0]
	require.Equal(t, "food:20:unit:clove", g.LineID)
	require.False(t, g.ToTaste)
	require.Equal(t, units.Quantity{Amount: 4, Unit: "clove"}, g.Display)
	require.Equal(t, []string{"Chili", "Pasta"}, usedInFoods(g))
	require.Equal(t, 3, l.Count) // beans, onion, garlic
}

func TestList_ToTasteFoldSameRecipeListedOnce(t *testing.T) {
	// The chili itself also takes 2 cloves: one line, the chili used once.
	foods := tasteFoods()
	foods.children[chiliID] = append(foods.children[chiliID],
		food.FoodComponent{ChildID: garlicID, ChildKind: food.KindLeaf, Amount: 2, Unit: "clove", Grams: 6})
	src := &fakeSource{sessions: []plate.CookSession{chiliSession(7, 4)}}
	l, err := newSvc(src, foods).List(context.Background(), day("2026-10-31"), day("2026-11-06"))
	require.NoError(t, err)

	lines := garlicLines(t, l)
	require.Len(t, lines, 1)
	require.Equal(t, []string{"Chili"}, usedInFoods(lines[0]))
}

func TestList_ToTasteOnlyStaysToTaste(t *testing.T) {
	foods := tasteFoods()
	src := &fakeSource{sessions: []plate.CookSession{chiliSession(7, 4), pastaSession(8)}}
	l, err := newSvc(src, foods).List(context.Background(), day("2026-10-31"), day("2026-11-06"))
	require.NoError(t, err)

	lines := garlicLines(t, l)
	require.Len(t, lines, 1)
	require.Equal(t, "food:20:taste", lines[0].LineID)
	require.True(t, lines[0].ToTaste)
	require.Equal(t, units.Quantity{}, lines[0].Display)
	require.Equal(t, []string{"Chili"}, usedInFoods(lines[0]))
}

func TestList_ToTasteFoldsIntoFirstOfTwoUnits(t *testing.T) {
	// Garlic in cloves and in tsp (no known weight: two lines, C1). The
	// to-taste use joins the first line by id only; the other keeps its id
	// and its uses.
	foods := tasteFoods(
		food.FoodComponent{ChildID: garlicID, ChildKind: food.KindLeaf, Amount: 4, Unit: "clove", Grams: 12},
		food.FoodComponent{ChildID: garlicID, ChildKind: food.KindLeaf, Amount: 1, Unit: "tsp", Grams: 3},
	)
	src := &fakeSource{sessions: []plate.CookSession{chiliSession(7, 4), pastaSession(8)}}
	l, err := newSvc(src, foods).List(context.Background(), day("2026-10-31"), day("2026-11-06"))
	require.NoError(t, err)

	lines := garlicLines(t, l)
	require.Len(t, lines, 2)
	byID := map[string]shopping.Item{}
	for _, it := range lines {
		require.False(t, it.ToTaste)
		byID[it.LineID] = it
	}
	require.Equal(t, []string{"Chili", "Pasta"}, usedInFoods(byID["food:20:unit:clove"]))
	require.Equal(t, units.Quantity{Amount: 1, Unit: "tsp"}, byID["food:20:unit:tsp"].Display)
	require.Equal(t, []string{"Pasta"}, usedInFoods(byID["food:20:unit:tsp"]))
}

func TestList_ToTasteFoldsIntoWeightLine(t *testing.T) {
	// A weight line and a unit line: the weight line ("mass") takes it.
	foods := tasteFoods(
		food.FoodComponent{ChildID: garlicID, ChildKind: food.KindLeaf, Amount: 10, Unit: "g", Grams: 10},
		food.FoodComponent{ChildID: garlicID, ChildKind: food.KindLeaf, Amount: 4, Unit: "clove", Grams: 12},
	)
	src := &fakeSource{sessions: []plate.CookSession{chiliSession(7, 4), pastaSession(8)}}
	l, err := newSvc(src, foods).List(context.Background(), day("2026-10-31"), day("2026-11-06"))
	require.NoError(t, err)

	lines := garlicLines(t, l)
	require.Len(t, lines, 2)
	for _, it := range lines {
		if it.LineID == "food:20:mass" {
			require.Equal(t, []string{"Chili", "Pasta"}, usedInFoods(it))
		} else {
			require.Equal(t, "food:20:unit:clove", it.LineID)
			require.Equal(t, []string{"Pasta"}, usedInFoods(it))
		}
	}
}

func TestList_ToTasteFoldsIntoPlateOnlyAmount(t *testing.T) {
	// Two chili sessions take garlic to taste; the only amount is a plate's
	// leaf component (1 clove × 2 eaters). Each session joins once, the
	// leaf use stays, and the amount is unchanged.
	foods := tasteFoods()
	src := &fakeSource{
		sessions: []plate.CookSession{chiliSession(7, 4), chiliSession(9, 4)},
		leaves: []shopping.LeafUse{
			{FoodID: garlicID, Date: day("2026-11-03"), SlotID: dinner, Eaters: 2, Amount: 1, Unit: "clove", Grams: 3},
		},
	}
	l, err := newSvc(src, foods).List(context.Background(), day("2026-10-31"), day("2026-11-06"))
	require.NoError(t, err)

	lines := garlicLines(t, l)
	require.Len(t, lines, 1)
	g := lines[0]
	require.Equal(t, "food:20:unit:clove", g.LineID)
	require.Equal(t, units.Quantity{Amount: 2, Unit: "clove"}, g.Display)
	var sessions []int64
	leaves := 0
	for _, u := range g.UsedIn {
		if u.SessionID == nil {
			leaves++
			continue
		}
		sessions = append(sessions, *u.SessionID)
	}
	require.ElementsMatch(t, []int64{7, 9}, sessions)
	require.Equal(t, 1, leaves)
}

// The pasta uses a garlic sauce (a recipe). The sauce's ingredients are on the
// list without an amount when the sauce has no quantities, or when the pasta
// does not say how much sauce it takes.
func TestList_NestedRecipeWithoutQuantityIsListed(t *testing.T) {
	const (
		sauceID = 21
		pasteID = 22
	)
	leaf := func(id int64, toTaste bool) food.FoodComponent {
		return food.FoodComponent{ChildID: id, ChildKind: food.KindLeaf, Amount: 10, Unit: "g", Grams: 10, ToTaste: toTaste}
	}
	recipe := func(id int64, toTaste bool) food.FoodComponent {
		return food.FoodComponent{ChildID: id, ChildKind: food.KindComposed, Amount: 50, Unit: "g", Grams: 50, ToTaste: toTaste}
	}
	cases := map[string]struct {
		pasta, sauce, paste []food.FoodComponent
	}{
		"the sauce has no quantities": {
			pasta: []food.FoodComponent{recipe(sauceID, false)},
			sauce: []food.FoodComponent{leaf(garlicID, true)},
		},
		"the pasta takes the sauce without a quantity": {
			pasta: []food.FoodComponent{recipe(sauceID, true)},
			sauce: []food.FoodComponent{leaf(garlicID, false)},
		},
		"two levels down": {
			pasta: []food.FoodComponent{recipe(sauceID, false)},
			sauce: []food.FoodComponent{recipe(pasteID, true)},
			paste: []food.FoodComponent{leaf(garlicID, false)},
		},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			foods := tasteFoods(tc.pasta...)
			foods.foods[sauceID] = &food.Food{ID: sauceID, Kind: food.KindComposed, Name: "Sauce"}
			foods.foods[pasteID] = &food.Food{ID: pasteID, Kind: food.KindComposed, Name: "Paste"}
			foods.children[sauceID], foods.children[pasteID] = tc.sauce, tc.paste
			src := &fakeSource{sessions: []plate.CookSession{pastaSession(8)}}
			l, err := newSvc(src, foods).List(context.Background(), day("2026-10-31"), day("2026-11-06"))
			require.NoError(t, err)

			lines := garlicLines(t, l)
			require.Len(t, lines, 1)
			require.True(t, lines[0].ToTaste)
			require.Equal(t, []string{"Pasta"}, usedInFoods(lines[0]))
		})
	}
}
