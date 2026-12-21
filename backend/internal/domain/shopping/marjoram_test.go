package shopping_test

import (
	"context"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/domain/plate"
	"github.com/jaltszeimer/plantry/backend/internal/domain/shopping"
)

func TestMarjoram(t *testing.T) {
	f := ac1Foods()
	f.foods[beansID].Name = "Dry rice"
	f.foods[chiliID].Name = "Curry"
	f.foods[sauceID].Name = "Rice bowl"
	for id, g := range map[int64]float64{chiliID: 300, sauceID: 150} {
		c := f.children[id][0]
		c.ChildID = beansID
		c.Amount = g
		c.Grams = g
		f.children[id] = f.children[id][:1]
		f.children[id][0] = c
	}
	b := chiliSession(8, 2)
	b.FoodID = sauceID
	b.CookDate = day("2026-11-02")
	for portions, want := range map[int]float64{5: 525, 4: 450, 6: 600} {
		src := &fakeSource{sessions: []plate.CookSession{chiliSession(7, float64(portions)), b}}
		l, err := newSvc(src, f).List(context.Background(), day("2026-10-31"), day("2026-11-06"))
		require.NoError(t, err)
		require.Equal(t, 1, l.Count)
		_, r := findItem(t, l, beansID)
		require.True(t, shopping.ValidLineID(beansID, r.LineID))
		require.Equal(t, want, r.TotalGrams, "portions: %d", portions)
		require.Len(t, r.UsedIn, 2)
	}
}
