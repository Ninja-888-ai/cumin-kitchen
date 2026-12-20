package plate_test

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/adapters/sqlite"
	"github.com/jaltszeimer/plantry/backend/internal/domain/plate"
	"github.com/jaltszeimer/plantry/backend/internal/domain/shopping"
)

func TestCuminLinkedLunch(t *testing.T) {
	for _, tc := range []struct {
		name          string
		before, after float64
	}{
		{"exact", 5, 4},
		{"surplus", 6, 6},
	} {
		t.Run(tc.name, func(t *testing.T) {
			e := newEnv(t)
			e.exec("INSERT INTO food_components (parent_id,child_id,amount,unit,grams) VALUES (?, ?, 300, 'g', 300), (?, ?, 150, 'g', 150)", e.chili, e.rice, e.curry, e.rice)
			e.create(tue, e.dinner, f64(2), composed(e.curry, 1))
			shop := shopping.NewService(shopping.Deps{Source: sqlite.NewShoppingRepo(e.db), Foods: sqlite.NewFoodRepo(e.db), Settings: e.settings, Slots: sqlite.NewSlotRepo(e.db)})
			check := func(n float64) {
				l, err := shop.List(e.ctx, day(sun), day(wed))
				require.NoError(t, err)
				require.Equal(t, 1, l.Count)
				r := l.Sections[0].Items[0]
				require.Equal(t, e.rice, r.FoodID)
				require.Len(t, r.UsedIn, 2)
				require.Equal(t, 75*n+150, r.TotalGrams)
				t.Log(r.Display)
			}
			dinner := e.create(sun, e.dinner, f64(3), composed(e.chili, 1))
			id := sessionOf(dinner, 0)
			v, err := e.svc.AddLeftovers(e.ctx, id, []plate.CellKey{{Date: day(mon), SlotID: e.lunch}})
			require.NoError(t, err)
			require.Equal(t, 5.0, v.Portions)
			if tc.before > 5 {
				_, err = e.svc.SetSessionPortions(e.ctx, id, plate.SessionPortions{Portions: tc.before})
				require.NoError(t, err)
			}
			check(tc.before)
			lunch := e.plateAt(mon, e.lunch)
			require.Equal(t, 2.0, lunch.Eaters)
			_, err = e.svc.UpdateMeal(e.ctx, lunch.ID, plate.PlatePatch{Eaters: f64(1)})
			require.NoError(t, err)
			check(tc.after)
			got := e.session(id)
			require.Equal(t, tc.after, got.Portions)
			require.Len(t, got.Links, 2)
			require.Equal(t, 3.0, got.Links[0].Portions)
			require.Equal(t, 1.0, got.Links[1].Portions)
		})
	}
}
