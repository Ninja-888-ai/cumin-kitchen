package plate_test

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/plate"
)

// The week plan's people menu offers 1 to 25 per meal.
func TestCuminEatersUpTo25(t *testing.T) {
	e := newEnv(t)
	chili := cuminRecipe(e, "Rice chili", 4, e.rice, 300, "g")
	dinner := e.create(sun, e.dinner, f64(2), composed(chili.ID, 1))

	_, err := e.svc.Update(e.ctx, dinner.ID, plate.PlatePatch{Eaters: f64(25)})
	require.NoError(t, err)
	require.Equal(t, 25.0, e.plateAt(sun, e.dinner).Eaters)

	_, err = e.svc.Update(e.ctx, dinner.ID, plate.PlatePatch{Eaters: f64(26)})
	require.ErrorIs(t, err, domain.ErrInvalidInput)
	require.Equal(t, 25.0, e.plateAt(sun, e.dinner).Eaters)
}
