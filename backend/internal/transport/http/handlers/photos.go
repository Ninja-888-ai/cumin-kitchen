package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/jaltszeimer/plantry/backend/internal/domain/photo"
)

// PhotoService is the port the PhotoHandler calls.
type PhotoService interface {
	Find(ctx context.Context, foodID int64, query string) (*photo.Options, error)
	Words(ctx context.Context, foodID int64) ([]string, error)
	Pick(ctx context.Context, foodID int64, ref string) (string, error)
	CreditOf(ctx context.Context, foodID int64) (*photo.Credit, error)
}

// PhotoHandler is the HTTP transport of the photo look-up.
type PhotoHandler struct {
	svc       PhotoService
	keepAlive time.Duration
}

// NewPhotoHandler constructs a PhotoHandler.
func NewPhotoHandler(svc PhotoService) *PhotoHandler {
	return &PhotoHandler{svc: svc, keepAlive: keepAliveEvery}
}

type photoOption struct {
	photo.Credit
	Ref      string `json:"ref"`
	ThumbURL string `json:"thumb_url"`
}

type photoOptionsResponse struct {
	// Query is what was searched: the recipe's name when the request had none.
	Query  string        `json:"query"`
	Photos []photoOption `json:"photos"`
}

type photoWordsResponse struct {
	Words []string `json:"words"`
}

type photoCreditResponse struct {
	Credit *photo.Credit `json:"credit"`
}

func photoFoodID(w http.ResponseWriter, r *http.Request) (int64, bool) {
	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		writeError(w, http.StatusBadRequest, "error.invalid_id")
	}
	return id, err == nil
}

// Find handles GET /api/foods/{id}/photos?q=. A busy source is asked again for
// up to a minute, so the answer is kept alive.
func (h *PhotoHandler) Find(w http.ResponseWriter, r *http.Request) {
	id, ok := photoFoodID(w, r)
	if !ok {
		return
	}
	k := keepAlive(w, h.keepAlive)
	defer k.Stop()
	found, err := h.svc.Find(r.Context(), id, r.URL.Query().Get("q"))
	k.Stop()
	if err != nil {
		status, key := toHTTP(k, err)
		writeError(k, status, key)
		return
	}
	res := photoOptionsResponse{Query: found.Query, Photos: make([]photoOption, len(found.Photos))}
	for i, p := range found.Photos {
		res.Photos[i] = photoOption{Credit: p.Credit, Ref: p.Ref, ThumbURL: p.ThumbURL}
	}
	writeJSON(k, http.StatusOK, res)
}

// Words handles POST /api/foods/{id}/photos/words. A local model can take
// longer than Safari waits, so the answer is kept alive.
func (h *PhotoHandler) Words(w http.ResponseWriter, r *http.Request) {
	id, ok := photoFoodID(w, r)
	if !ok {
		return
	}
	k := keepAlive(w, h.keepAlive)
	defer k.Stop()
	words, err := h.svc.Words(r.Context(), id)
	k.Stop()
	if err != nil {
		status, key := toHTTP(k, err)
		writeError(k, status, key)
		return
	}
	writeJSON(k, http.StatusOK, photoWordsResponse{Words: words})
}

// Pick handles POST /api/foods/{id}/photo.
func (h *PhotoHandler) Pick(w http.ResponseWriter, r *http.Request) {
	id, ok := photoFoodID(w, r)
	if !ok {
		return
	}
	var req struct {
		Ref string `json:"ref"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "error.invalid_body")
		return
	}
	path, err := h.svc.Pick(r.Context(), id, req.Ref)
	if err != nil {
		status, key := toHTTP(w, err)
		writeError(w, status, key)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"image_path": path})
}

// Credit handles GET /api/foods/{id}/photo-credit.
func (h *PhotoHandler) Credit(w http.ResponseWriter, r *http.Request) {
	id, ok := photoFoodID(w, r)
	if !ok {
		return
	}
	c, err := h.svc.CreditOf(r.Context(), id)
	if err != nil {
		status, key := toHTTP(w, err)
		writeError(w, status, key)
		return
	}
	writeJSON(w, http.StatusOK, photoCreditResponse{Credit: c})
}
