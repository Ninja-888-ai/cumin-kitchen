package photosource

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/photo"
)

const soupID = "9a697862-d997-4f8b-a674-bfff2ba8b0b4"

func openverseClient(t *testing.T, handler http.HandlerFunc) *Openverse {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, userAgent, r.Header.Get("User-Agent"))
		handler(w, r)
	}))
	t.Cleanup(srv.Close)
	o := NewOpenverse(srv.Client())
	o.api = srv.URL + "/v1/images/"
	return o
}

func openverseSoup() obj {
	return obj{
		"id": soupID, "title": "Lentil Soup (Recipe)", "creator": "Ann", "license": "by-nc-sa", "license_version": "2.0",
		"license_url":         "https://creativecommons.org/licenses/by-nc-sa/2.0/",
		"foreign_landing_url": "https://www.flickr.com/photos/1/2", "url": "http://192.168.1.1/a.jpg",
		"source": "flickr", "width": 500, "height": 398, "filetype": nil,
	}
}

func TestOpenverseSearch(t *testing.T) {
	o := openverseClient(t, func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, "lentil soup", r.URL.Query().Get("q"))
		assert.NotContains(t, r.URL.Query().Get("license"), "nd")
		bad := openverseSoup()
		bad["id"] = "../../admin"
		assert.NoError(t, json.NewEncoder(w).Encode(obj{"results": []obj{openverseSoup(), bad}}))
	})
	got, err := o.Search(context.Background(), "lentil soup")
	require.NoError(t, err)
	assert.Equal(t, []photo.Photo{{
		ID: soupID,
		Credit: photo.Credit{
			Source: "Flickr", SourcePage: "https://www.flickr.com/photos/1/2", Title: "Lentil Soup (Recipe)", Author: "Ann",
			License: "CC BY-NC-SA 2.0", LicenseURL: "https://creativecommons.org/licenses/by-nc-sa/2.0/",
		},
		ThumbURL: o.api + soupID + "/thumb/", Width: 500, Height: 398,
	}}, got)
}

func TestOpenverseSearch_Fails(t *testing.T) {
	for name, handler := range map[string]http.HandlerFunc{
		"day's searches used": func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusTooManyRequests) },
		"not JSON":            func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte("<html>")) },
	} {
		t.Run(name, func(t *testing.T) {
			_, err := openverseClient(t, handler).Search(context.Background(), "secret soup")
			require.ErrorIs(t, err, domain.ErrPhotoSourceFailed)
		})
	}
	o := NewOpenverse(http.DefaultClient)
	o.api = "http://127.0.0.1:1/"
	_, err := o.Search(context.Background(), "secret soup")
	require.ErrorIs(t, err, domain.ErrPhotoSourceFailed)
	assert.NotContains(t, err.Error(), "secret", "the log must not hold what the user searched")
}

func TestOpenverseDownload(t *testing.T) {
	fullSize := true
	o := openverseClient(t, func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/v1/images/"+soupID+"/":
			assert.NoError(t, json.NewEncoder(w).Encode(openverseSoup()))
		case strings.HasSuffix(r.URL.Path, "/thumb/") && r.URL.Query().Get("full_size") == "":
			_, _ = w.Write([]byte("small"))
		case strings.HasSuffix(r.URL.Path, "/thumb/") && fullSize:
			_, _ = w.Write([]byte("large"))
		case strings.HasSuffix(r.URL.Path, "/thumb/"):
			w.WriteHeader(http.StatusFailedDependency)
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	})
	p, data, err := o.Download(context.Background(), soupID)
	require.NoError(t, err)
	assert.Equal(t, "large", string(data))
	assert.Equal(t, "Ann", p.Author)

	fullSize = false
	_, data, err = o.Download(context.Background(), soupID)
	require.NoError(t, err)
	assert.Equal(t, "small", string(data))

	_, _, err = o.Download(context.Background(), strings.Replace(soupID, "9", "8", 1))
	require.ErrorIs(t, err, domain.ErrNotFound)
	_, _, err = o.Download(context.Background(), "../stats")
	assert.ErrorIs(t, err, domain.ErrInvalidInput)
}

func TestNames(t *testing.T) {
	assert.Equal(t, "CC0 1.0", licenseName("cc0", "1.0"))
	assert.Equal(t, "Public domain", licenseName("pdm", "1.0"))
	assert.Equal(t, "Wikimedia Commons", sourceName("wikimedia"))
	assert.Equal(t, "Openverse", sourceName(""))
	assert.Equal(t, "museum", sourceName("museum"))
	assert.Len(t, []rune(short(strings.Repeat("ä", maxAuthor+9))), maxAuthor+1)
}
