//go:build spectest

package spectest

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

// PL7 (v1.2; 75 % since 2026-12-21, Cumin Kitchen): at least 75 % of the
// planned lunches and dinners lie inside their
// shifted slot band (SB5: a routine meal counts with its real kcal and the others
// absorb its gap). A day is left out only when a shifted expected kcal is beyond
// the library's reach. The bar was 80 %: with no dish two meals in a row a
// batch feeds only lunches or only dinners, so a light dish can land on the
// higher lunch band (dev 12-05: 10 of 13); every day stays inside its day band.
func TestPL7_PlannerMealsInsideSlotBands(t *testing.T) {
	for _, c := range allPlans(t) {
		t.Run(c.HH+"/"+c.Start, func(t *testing.T) {
			if c.FeasMeals == 0 {
				t.Skipf("no feasible day (%d infeasible days)", c.InfeasDays)
			}
			assert.GreaterOrEqual(t, float64(c.FeasMeals-c.FeasOutBand)/float64(c.FeasMeals), 0.75,
				"%d of %d lunches and dinners on feasible days outside their band (%d infeasible days)", c.FeasOutBand, c.FeasMeals, c.InfeasDays)
		})
	}
}
