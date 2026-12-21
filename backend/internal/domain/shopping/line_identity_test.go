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

func TestLineIdentityAcrossRecalculation(t *testing.T) {
	foods := ac1Foods()
	foods.children[chiliID] = []food.FoodComponent{
		{ChildID: beansID, Amount: 1, Unit: "cup", Grams: 240, GramsSource: food.GramsSourceFallback},
		{ChildID: beansID, Amount: 0.5, Unit: "cups", Grams: 120, GramsSource: food.GramsSourceDefault},
		{ChildID: beansID, Amount: 0.25, Unit: "tsp", Grams: 1.25},
		{ChildID: beansID, Amount: 16, Unit: "oz", Grams: 453.592},
		{ChildID: beansID, ToTaste: true},
	}
	src := &fakeSource{sessions: []plate.CookSession{chiliSession(7, 4)}, leaves: []shopping.LeafUse{
		{FoodID: beansID, Eaters: 2, Amount: 0.25, Unit: "cup", Grams: 60, GramsSource: food.GramsSourceFallback},
	}}
	list := func() []shopping.Item {
		l, err := newSvc(src, foods).List(context.Background(), day("2026-10-31"), day("2026-11-06"))
		require.NoError(t, err)
		require.Equal(t, 3, l.Count)
		return l.Sections[0].Items
	}
	before := list()
	require.Equal(t, units.Quantity{Amount: 455, Unit: "g"}, before[0].Display) // rounded for display
	require.InDelta(t, 453.592, before[0].TotalGrams, 1e-6)
	require.Len(t, before[0].UsedIn, 1) // the to-taste use folds into the weight line once
	require.Equal(t, units.Quantity{Amount: 2, Unit: "cup"}, before[1].Display)
	require.Len(t, before[1].UsedIn, 2)
	require.Equal(t, units.Quantity{Amount: 0.25, Unit: "tsp"}, before[2].Display)

	foods.foods[beansID].Name = "Flour"
	src.sessions[0] = chiliSession(9, 8)
	foods.children[chiliID][3] = food.FoodComponent{ChildID: beansID, Amount: 0.5, Unit: "kg", Grams: 500}
	after := list()
	require.Equal(t, "kg", after[0].Display.Unit)
	require.Equal(t, 3.5, after[1].Display.Amount)
	for i, id := range []string{"food:10:mass", "food:10:unit:cup", "food:10:unit:tsp"} {
		require.True(t, shopping.ValidLineID(beansID, id))
		require.Equal(t, id, before[i].LineID)
		require.Equal(t, id, after[i].LineID)
	}
}
