package handlers_test

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/adapters/imagestore"
	"github.com/jaltszeimer/plantry/backend/internal/adapters/sqlite"
	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/food"
	"github.com/jaltszeimer/plantry/backend/internal/domain/photo"
	"github.com/jaltszeimer/plantry/backend/internal/testhelper"
	"github.com/jaltszeimer/plantry/backend/internal/transport/http/handlers"
)

// photoLibrary knows one photo, "File:Dal.jpg", and a broken one.
type photoLibrary struct{ dal photo.Photo }

func (photoLibrary) Key() string { return "lib" }

func (l photoLibrary) Search(_ context.Context, q string) ([]photo.Photo, error) {
	if q == "offline" {
		return nil, domain.ErrPhotoSourceFailed
	}
	return []photo.Photo{l.dal}, nil
}

func (l photoLibrary) Download(_ context.Context, title string) (*photo.Photo, []byte, error) {
	switch title {
	case l.dal.Title:
		var b bytes.Buffer
		err := png.Encode(&b, image.NewRGBA(image.Rect(0, 0, 4, 4)))
		return &l.dal, b.Bytes(), err
	case "File:Broken.jpg":
		return &l.dal, []byte("not a picture"), nil
	}
	return nil, nil, domain.ErrNotFound
}

func TestPhotoHandler_PickSavesPhotoAndCredit(t *testing.T) {
	db := testhelper.NewTestDB(t)
	repo := sqlite.NewFoodRepo(db)
	svc := food.NewService(repo)
	store, err := imagestore.New(t.TempDir(), http.DefaultClient)
	require.NoError(t, err)
	credit := photo.Credit{
		Source: "Wikimedia Commons", SourcePage: "https://commons.wikimedia.org/wiki/File:Dal.jpg", Title: "File:Dal.jpg",
		Author: "Ann", License: "CC BY 4.0", LicenseURL: "https://creativecommons.org/licenses/by/4.0",
	}
	h := handlers.NewPhotoHandler(photo.NewService(photo.Deps{
		Sources: []photo.Source{photoLibrary{photo.Photo{ID: "File:Dal.jpg", Credit: credit, ThumbURL: "https://upload.wikimedia.org/dal.jpg", Width: 900, Height: 900}}},
		Foods:   svc, Images: store, Credits: sqlite.NewPhotoCreditRepo(db), Tx: sqlite.NewTxRunner(db),
	}))
	foods := handlers.NewFoodHandler(svc, food.NewNutritionResolver(repo), store)
	r := chi.NewRouter()
	r.Get("/{id}/photos", h.Find)
	r.Post("/{id}/photos/words", h.Words)
	r.Post("/{id}/photo", h.Pick)
	r.Get("/{id}/photo-credit", h.Credit)
	r.Delete("/{id}/image", foods.DeleteImage)

	role, ref := food.RoleMain, 4.0
	dal := &food.Food{Name: "Dal", Kind: food.KindComposed, Role: &role, ReferencePortions: &ref}
	require.NoError(t, repo.Create(context.Background(), dal))
	do := func(method, path, body string, want int) string {
		t.Helper()
		resp := httptest.NewRecorder()
		r.ServeHTTP(resp, httptest.NewRequest(method, path, strings.NewReader(body)))
		require.Equal(t, want, resp.Code, resp.Body.String())
		return resp.Body.String()
	}
	base := "/" + strconv.FormatInt(dal.ID, 10)
	storedCredit := func() *photo.Credit {
		t.Helper()
		var got struct{ Credit *photo.Credit }
		require.NoError(t, json.Unmarshal([]byte(do(http.MethodGet, base+"/photo-credit", "", http.StatusOK)), &got))
		return got.Credit
	}

	found := do(http.MethodGet, base+"/photos", "", http.StatusOK)
	assert.Contains(t, found, `"query":"Dal food"`)
	assert.Contains(t, found, `"ref":"lib:File:Dal.jpg"`)
	assert.Contains(t, found, `"thumb_url":"https://upload.wikimedia.org/dal.jpg"`)
	assert.Contains(t, found, `"author":"Ann"`)
	assert.Contains(t, do(http.MethodGet, base+"/photos?q=offline", "", http.StatusBadGateway), "error.photo.source_failed")
	assert.Nil(t, storedCredit())

	do(http.MethodPost, base+"/photo", `{`, http.StatusBadRequest)
	do(http.MethodPost, base+"/photo", `{"ref":"lib:File:Other.jpg"}`, http.StatusNotFound)
	do(http.MethodPost, base+"/photo", `{"ref":"lib:File:Broken.jpg"}`, http.StatusBadGateway)
	do(http.MethodPost, base+"/photo", `{"ref":"elsewhere:File:Dal.jpg"}`, http.StatusBadRequest)
	do(http.MethodPost, "/99999/photo", `{"ref":"lib:File:Dal.jpg"}`, http.StatusNotFound)
	do(http.MethodPost, "/x/photo", `{}`, http.StatusBadRequest)
	assert.Nil(t, storedCredit())

	for range 2 { // the second pick replaces the first
		assert.Contains(t, do(http.MethodPost, base+"/photo", `{"ref":"lib:File:Dal.jpg"}`, http.StatusOK), "image_path")
		assert.Equal(t, &credit, storedCredit())
	}
	got, err := repo.Get(context.Background(), dal.ID)
	require.NoError(t, err)
	assert.NotNil(t, got.ImagePath)

	// Another picture or none: the credit goes with the photo.
	do(http.MethodDelete, base+"/image", "", http.StatusNoContent)
	assert.Nil(t, storedCredit())

	assert.Contains(t, do(http.MethodPost, base+"/photos/words", "", http.StatusServiceUnavailable), "error.ai.provider_missing")
}
