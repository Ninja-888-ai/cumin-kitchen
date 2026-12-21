package plate_test

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/domain/plate"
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
			chili := cuminRecipe(e, "Rice chili", 4, e.rice, 300, "g")
			curry := cuminRecipe(e, "Rice curry", 2, e.rice, 150, "g")
			other := e.create(tue, e.dinner, f64(2), composed(curry.ID, 1))
			dinner := e.create(sun, e.dinner, f64(3), composed(chili.ID, 1))
			id := sessionOf(dinner, 0)
			v, err := e.svc.AddLeftovers(e.ctx, id, []plate.CellKey{cell(mon, e.lunch)})
			require.NoError(t, err)
			require.Equal(t, 5.0, v.Portions)
			if tc.before > 5 {
				_, err = e.svc.SetSessionPortions(e.ctx, id, plate.SessionPortions{Portions: tc.before})
				require.NoError(t, err)
			}
			before := cuminShopping(e, day(sun), e.rice, id, sessionOf(other, 0))
			require.Equal(t, 75*tc.before+150, before.TotalGrams)
			require.NotEmpty(t, before.LineID)
			lunch := e.plateAt(mon, e.lunch)
			require.NotNil(t, lunch)
			require.Equal(t, 2.0, lunch.Eaters)
			_, err = e.svc.UpdateMeal(e.ctx, lunch.ID, plate.PlatePatch{Eaters: f64(1)})
			require.NoError(t, err)
			after := cuminShopping(e, day(sun), e.rice, id, sessionOf(other, 0))
			require.Equal(t, 75*tc.after+150, after.TotalGrams)
			require.Equal(t, before.LineID, after.LineID)
			got := e.session(id)
			require.Equal(t, tc.after, got.Portions)
			require.Len(t, got.Links, 2)
			require.Equal(t, 3.0, got.Links[0].Portions)
			require.Equal(t, 1.0, got.Links[1].Portions)
		})
	}
}
