package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/food"
	"github.com/jaltszeimer/plantry/backend/internal/domain/importer"
)

// slowImport answers an extraction after delay.
type slowImport struct {
	delay time.Duration
	err   error
	got   importer.ExtractInput
}

func (s *slowImport) Extract(_ context.Context, in importer.ExtractInput) (*importer.Draft, error) {
	s.got = in
	time.Sleep(s.delay)
	if s.err != nil {
		return nil, s.err
	}
	return &importer.Draft{Name: "Soup"}, nil
}

func (*slowImport) ResolveLine(context.Context, string, string) ([]food.Candidate, error) {
	return nil, nil
}

func (*slowImport) Finalize(context.Context, importer.FinalizeInput) (*importer.FinalizedFood, error) {
	return nil, nil
}

func (*slowImport) Check(context.Context, *importer.Draft, string) (*importer.Check, error) {
	return &importer.Check{}, nil
}

func extractText(t *testing.T, svc *slowImport, body string) *httptest.ResponseRecorder {
	t.Helper()
	h := NewImportHandler(svc)
	h.keepAlive = 5 * time.Millisecond
	rec := httptest.NewRecorder()
	h.Extract(rec, httptest.NewRequest(http.MethodPost, "/api/import/extract", strings.NewReader(body)))
	return rec
}

func TestImportExtract_TextIsKeptAlive(t *testing.T) {
	svc := &slowImport{delay: 60 * time.Millisecond}
	rec := extractText(t, svc, `{"text":"Soup\n1 l water"}`)
	assert.Equal(t, http.StatusOK, rec.Code)
	assert.Equal(t, "application/json", rec.Header().Get("Content-Type"))
	assert.True(t, strings.HasPrefix(rec.Body.String(), " "), "spaces go out while the model works")
	var res extractResponse
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &res))
	assert.Equal(t, "Soup", res.Draft.Name)
	assert.Equal(t, "Soup\n1 l water", svc.got.Text)
}

func TestImportExtract_TextErrors(t *testing.T) {
	fail := &importer.ExtractError{Stage: importer.StageFallback, Err: domain.ErrImportTextNoRecipe}
	for _, tc := range []struct {
		name  string
		delay time.Duration
		code  int
	}{
		{"a fast error keeps its status", 0, http.StatusUnprocessableEntity},
		{"a late error comes in the body", 60 * time.Millisecond, http.StatusOK},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := extractText(t, &slowImport{delay: tc.delay, err: fail}, `{"text":"hi"}`)
			assert.Equal(t, tc.code, rec.Code)
			var body struct {
				MessageKey string `json:"message_key"`
				Status     int    `json:"status"`
			}
			require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &body))
			assert.Equal(t, "error.import.text_no_recipe", body.MessageKey)
			assert.Equal(t, http.StatusUnprocessableEntity, body.Status)
		})
	}
}

func TestImportExtract_NeedsExactlyOneSource(t *testing.T) {
	for _, body := range []string{`{}`, `{"text":"  "}`, `{"text":"a","url":"https://x.test"}`, `{"text":"a","html":"<p>"}`} {
		assert.Equal(t, http.StatusBadRequest, extractText(t, &slowImport{}, body).Code, body)
	}
}
