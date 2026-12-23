package handlers_test

import (
	"bytes"
	"context"
	"image"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/adapters/imagestore"
	"github.com/jaltszeimer/plantry/backend/internal/adapters/sqlite"
	"github.com/jaltszeimer/plantry/backend/internal/domain/food"
	"github.com/jaltszeimer/plantry/backend/internal/testhelper"
	"github.com/jaltszeimer/plantry/backend/internal/transport/http/handlers"
)

// A photo upload or removal writes the image path and leaves the recipe's
// ingredient weights alone, also when the food's portion says otherwise.
func TestFoodHandler_ImageKeepsIngredientWeights(t *testing.T) {
	ctx := context.Background()
	repo := sqlite.NewFoodRepo(testhelper.NewTestDB(t))
	store, err := imagestore.New(t.TempDir(), http.DefaultClient)
	require.NoError(t, err)
	h := handlers.NewFoodHandler(food.NewService(repo), food.NewNutritionResolver(repo), store)
	r := chi.NewRouter()
	r.Post("/{id}/image", h.Upload)
	r.Delete("/{id}/image", h.DeleteImage)

	src := food.SourceManual
	cabbage := &food.Food{Name: "Red cabbage", Kind: food.KindLeaf, Source: &src}
	require.NoError(t, repo.Create(ctx, cabbage))
	require.NoError(t, repo.UpsertPortion(ctx, &food.Portion{FoodID: cabbage.ID, Unit: "piece", Grams: 454}))
	role, ref := food.RoleMain, 4.0
	slaw := &food.Food{Name: "Slaw", Kind: food.KindComposed, Role: &role, ReferencePortions: &ref, Children: []food.FoodComponent{
		{ChildID: cabbage.ID, Amount: 0.5, Unit: "piece", Grams: 500, GramsSource: food.GramsSourceFallback},
	}}
	require.NoError(t, repo.Create(ctx, slaw))

	check := func(hasImage bool) {
		t.Helper()
		got, err := repo.Get(ctx, slaw.ID)
		require.NoError(t, err)
		assert.Equal(t, hasImage, got.ImagePath != nil)
		require.Len(t, got.Children, 1)
		assert.InDelta(t, 500, got.Children[0].Grams, 1e-9)
		assert.Equal(t, food.GramsSourceFallback, got.Children[0].GramsSource)
	}
	do := func(req *http.Request, want int) {
		t.Helper()
		resp := httptest.NewRecorder()
		r.ServeHTTP(resp, req)
		require.Equal(t, want, resp.Code, resp.Body.String())
	}
	path := "/" + strconv.FormatInt(slaw.ID, 10) + "/image"

	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	part, err := mw.CreateFormFile("image", "p.png")
	require.NoError(t, err)
	require.NoError(t, png.Encode(part, image.NewRGBA(image.Rect(0, 0, 4, 4))))
	require.NoError(t, mw.Close())
	upload := httptest.NewRequest(http.MethodPost, path, &body)
	upload.Header.Set("Content-Type", mw.FormDataContentType())
	do(upload, http.StatusOK)
	check(true)

	do(httptest.NewRequest(http.MethodDelete, path, http.NoBody), http.StatusNoContent)
	check(false)
	do(httptest.NewRequest(http.MethodDelete, "/99999/image", http.NoBody), http.StatusNotFound)
}
