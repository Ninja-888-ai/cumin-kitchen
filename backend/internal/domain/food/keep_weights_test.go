package food_test

import (
	"context"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/domain/food"
)

// weightRepo serves one saved recipe and a leaf whose portions disagree with
// the weights saved in it.
type weightRepo struct {
	fakeRepo
	saved   []food.FoodComponent
	written *food.Food
}

func (r *weightRepo) Get(_ context.Context, id int64) (*food.Food, error) {
	if id == 1 {
		return &food.Food{ID: 1, Kind: food.KindComposed, Children: r.saved}, nil
	}
	return &food.Food{ID: id, Name: "Red cabbage", Kind: food.KindLeaf}, nil
}

func (r *weightRepo) ListPortions(_ context.Context, foodID int64) ([]food.Portion, error) {
	if foodID == 3 { // no portion
		return nil, nil
	}
	return []food.Portion{{FoodID: foodID, Unit: "piece", Grams: 454}, {FoodID: foodID, Unit: "cup", Grams: 90}}, nil
}

func (r *weightRepo) Update(_ context.Context, f *food.Food) error {
	r.written = f
	return nil
}

func line(id int64, amount float64, unit string, grams float64, source string) food.FoodComponent {
	return food.FoodComponent{ChildID: id, Amount: amount, Unit: unit, Grams: grams, GramsSource: source}
}

func TestService_Update_KeepsSavedWeights(t *testing.T) {
	const portion, manual = food.GramsSourcePortion, food.GramsSourceManual
	saved := line(2, 0.5, "piece", 500, portion)
	tests := []struct {
		name  string
		saved []food.FoodComponent
		sent  []food.FoodComponent
		want  []food.FoodComponent
	}{
		{
			"an unchanged line keeps its weight",
			[]food.FoodComponent{saved},
			[]food.FoodComponent{line(2, 0.5, "piece", 500, "")},
			[]food.FoodComponent{saved},
		},
		{
			"an editor's own estimate does not replace the weight",
			[]food.FoodComponent{saved},
			[]food.FoodComponent{line(2, 0.5, "pcs", 227, "")},
			[]food.FoodComponent{saved},
		},
		{
			"another amount scales the weight",
			[]food.FoodComponent{saved},
			[]food.FoodComponent{line(2, 1, "piece", 500, "")},
			[]food.FoodComponent{line(2, 1, "piece", 1000, portion)},
		},
		{
			"another unit is estimated again",
			[]food.FoodComponent{saved},
			[]food.FoodComponent{line(2, 2, "cup", 500, "")},
			[]food.FoodComponent{line(2, 2, "cup", 180, portion)},
		},
		{
			"another food is estimated again",
			[]food.FoodComponent{saved},
			[]food.FoodComponent{line(4, 0.5, "piece", 500, "")},
			[]food.FoodComponent{line(4, 0.5, "piece", 227, portion)},
		},
		{
			"zero grams asks for a new estimate",
			[]food.FoodComponent{saved},
			[]food.FoodComponent{line(2, 0.5, "piece", 0, "")},
			[]food.FoodComponent{line(2, 0.5, "piece", 227, portion)},
		},
		{
			"an entered weight wins over the portion",
			[]food.FoodComponent{saved},
			[]food.FoodComponent{line(2, 0.5, "piece", 420, manual)},
			[]food.FoodComponent{line(2, 0.5, "piece", 420, manual)},
		},
		{
			"new grams on a unit without a portion are the new weight",
			[]food.FoodComponent{line(3, 1, "head", 600, manual)},
			[]food.FoodComponent{line(3, 1, "head", 700, "")},
			[]food.FoodComponent{line(3, 1, "head", 700, manual)},
		},
		{
			"a mass unit stays exact",
			[]food.FoodComponent{line(2, 100, "g", 100, food.GramsSourceDirect)},
			[]food.FoodComponent{line(2, 200, "g", 150, manual)},
			[]food.FoodComponent{line(2, 200, "g", 200, food.GramsSourceDirect)},
		},
		{
			"the same food twice: each line keeps its own weight",
			[]food.FoodComponent{line(2, 1, "piece", 900, portion), line(2, 0.5, "piece", 500, portion)},
			[]food.FoodComponent{line(2, 0.5, "piece", 500, ""), line(2, 2, "piece", 900, "")},
			[]food.FoodComponent{line(2, 0.5, "piece", 500, portion), line(2, 2, "piece", 1800, portion)},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			repo := &weightRepo{saved: tc.saved}
			role := food.RoleMain
			require.NoError(t, food.NewService(repo).Update(context.Background(), &food.Food{
				ID: 1, Name: "Slaw", Kind: food.KindComposed, Role: &role, Children: tc.sent,
			}))
			assert.Equal(t, tc.want, repo.written.Children)
		})
	}
}

func TestService_Update_NoQuantityLineTyped(t *testing.T) {
	noQty := line(2, 1, "g", 1, food.GramsSourceDirect)
	noQty.ToTaste = true
	repo := &weightRepo{saved: []food.FoodComponent{noQty}}
	role := food.RoleMain
	require.NoError(t, food.NewService(repo).Update(context.Background(), &food.Food{
		ID: 1, Name: "Slaw", Kind: food.KindComposed, Role: &role,
		Children: []food.FoodComponent{noQty, line(2, 2, "piece", 0, "")},
	}))
	assert.True(t, repo.written.Children[0].ToTaste)
	assert.InDelta(t, 908, repo.written.Children[1].Grams, 1e-9)
}

func TestScale_Weight(t *testing.T) {
	ref := 2.0
	taste := line(7, 1, "piece", 50, "")
	taste.ToTaste = true
	sc, err := food.Scale(&food.Food{Kind: food.KindComposed, ReferencePortions: &ref, Children: []food.FoodComponent{
		line(2, 0.5, "piece", 500, ""),
		line(3, 1, "cup", 202.8, ""),
		line(4, 1, "lb", 453.592, ""),
		line(5, 200, "g", 200, ""),
		line(6, 0.0625, "tsp", 0.4, ""),
		taste,
	}}, 4)
	require.NoError(t, err)
	type shown struct {
		amount float64
		unit   string
		about  bool
	}
	want := []*shown{{1, "kg", true}, {405, "g", true}, {905, "g", false}, nil, nil, nil}
	for i, w := range want {
		in := sc.Ingredients[i]
		if w == nil {
			assert.Nil(t, in.Weight, "line %d", i)
			continue
		}
		require.NotNil(t, in.Weight, "line %d", i)
		assert.Equal(t, *w, shown{in.Weight.Amount, in.Weight.Unit, in.WeightApproximate}, "line %d", i)
	}
}
