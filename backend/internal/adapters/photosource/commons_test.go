package photosource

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
	"github.com/jaltszeimer/plantry/backend/internal/domain/photo"
)

type obj = map[string]any

// commonsPage is one page as the Commons API returns it.
func commonsPage(origin, title string, index int, change func(info obj)) obj {
	info := obj{
		"width": 3000, "height": 2000, "mime": "image/jpeg",
		"thumburl":       origin + "/thumb/a.jpg",
		"descriptionurl": "https://commons.wikimedia.org/wiki/" + title,
		"extmetadata": obj{
			"Artist":           obj{"value": `<a href="//x">Ann &amp; Bob</a>`},
			"LicenseShortName": obj{"value": "CC BY-SA 4.0"},
			"LicenseUrl":       obj{"value": "//creativecommons.org/licenses/by-sa/4.0"},
		},
	}
	if change != nil {
		change(info)
	}
	return obj{"title": title, "index": index, "imageinfo": []obj{info}}
}

func testClient(t *testing.T, handler func(origin string, w http.ResponseWriter, r *http.Request)) *Commons {
	t.Helper()
	var srv *httptest.Server
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, userAgent, r.Header.Get("User-Agent"))
		handler(srv.URL, w, r)
	}))
	t.Cleanup(srv.Close)
	c := NewCommons(srv.Client())
	c.api, c.imageOrigins, c.retryWait = srv.URL+"/api", []string{srv.URL + "/"}, time.Millisecond
	return c
}

func answer(t *testing.T, w http.ResponseWriter, pages ...obj) {
	t.Helper()
	assert.NoError(t, json.NewEncoder(w).Encode(obj{"query": obj{"pages": pages}}))
}

func TestCommonsSearch_MapsAndOrdersUsablePhotos(t *testing.T) {
	c := testClient(t, func(origin string, w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, "filetype:bitmap lentil soup", r.URL.Query().Get("gsrsearch"))
		answer(t, w,
			commonsPage(origin, "File:Second.jpg", 2, func(i obj) {
				i["descriptionurl"] = "javascript:alert(1)"
				i["extmetadata"].(obj)["LicenseUrl"] = obj{"value": "javascript:alert(1)"}
				i["extmetadata"].(obj)["Artist"] = obj{"value": 7}
			}),
			commonsPage(origin, "File:First.jpg", 1, nil),
			commonsPage(origin, "File:Tiff.tif", 3, func(i obj) { i["mime"] = "image/tiff" }),
			commonsPage(origin, "File:No license.jpg", 4, func(i obj) { i["extmetadata"] = obj{} }),
			commonsPage(origin, "File:Elsewhere.jpg", 5, func(i obj) { i["thumburl"] = "http://192.168.1.1/a.jpg" }),
			obj{"title": "File:Missing.jpg", "missing": true},
		)
	})
	got, err := c.Search(context.Background(), "lentil soup")
	require.NoError(t, err)
	require.Len(t, got, 2)
	assert.Equal(t, photo.Credit{
		Source: "Wikimedia Commons", SourcePage: "https://commons.wikimedia.org/wiki/File:First.jpg",
		Title: "File:First.jpg", Author: "Ann & Bob", License: "CC BY-SA 4.0",
		LicenseURL: "https://creativecommons.org/licenses/by-sa/4.0",
	}, got[0].Credit)
	assert.Equal(t, 3000, got[0].Width)
	assert.Equal(t, photo.Credit{Source: "Wikimedia Commons", Title: "File:Second.jpg", License: "CC BY-SA 4.0"}, got[1].Credit)
}

func TestCommonsSearch_SourceFails(t *testing.T) {
	for name, handler := range map[string]http.HandlerFunc{
		"error with status 200": func(w http.ResponseWriter, _ *http.Request) {
			_, _ = w.Write([]byte(`{"error":{"code":"ratelimited"}}`))
		},
		"status 429": func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusTooManyRequests) },
		"not JSON":   func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte("<html>")) },
		"too large":  func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write(make([]byte, maxAPIBytes+1)) },
	} {
		t.Run(name, func(t *testing.T) {
			c := testClient(t, func(_ string, w http.ResponseWriter, r *http.Request) { handler(w, r) })
			_, err := c.Search(context.Background(), "soup")
			assert.ErrorIs(t, err, domain.ErrPhotoSourceFailed)
		})
	}
}

func TestCommonsDownload(t *testing.T) {
	c := testClient(t, func(origin string, w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/thumb/a.jpg":
			_, _ = w.Write([]byte("picture"))
		case r.URL.Query().Get("titles") == "File:Soup.jpg":
			assert.Equal(t, downloadWidth, r.URL.Query().Get("iiurlwidth"))
			answer(t, w, commonsPage(origin, "File:Soup.jpg", 0, nil))
		default:
			answer(t, w, obj{"title": "File:Gone.jpg", "missing": true})
		}
	})
	p, data, err := c.Download(context.Background(), "File:Soup.jpg")
	require.NoError(t, err)
	assert.Equal(t, "picture", string(data))
	assert.Equal(t, "Ann & Bob", p.Author)

	_, _, err = c.Download(context.Background(), "File:Gone.jpg")
	require.ErrorIs(t, err, domain.ErrNotFound)
	for _, title := range []string{"", "Main Page", "File:A.jpg|File:B.jpg", "File:" + strings.Repeat("a", maxTitle)} {
		_, _, err = c.Download(context.Background(), title)
		assert.ErrorIs(t, err, domain.ErrInvalidInput, title)
	}
}

func TestCommonsSearch_TriesAgainWhenBusy(t *testing.T) {
	for name, tc := range map[string]struct {
		busy, wantCalls, status int
		wantErr                 error
	}{
		"answers in the end": {maxTries - 1, maxTries, http.StatusOK, nil},
		"stays busy":         {maxTries, maxTries, http.StatusOK, domain.ErrPhotoSourceFailed},
		"too many requests":  {1, 2, http.StatusTooManyRequests, nil},
	} {
		t.Run(name, func(t *testing.T) {
			calls := 0
			c := testClient(t, func(origin string, w http.ResponseWriter, _ *http.Request) {
				if calls++; calls <= tc.busy {
					w.WriteHeader(tc.status)
					_, _ = w.Write([]byte(`{"error":{"code":"cirrussearch-too-busy-error"}}`))
					return
				}
				answer(t, w, commonsPage(origin, "File:Soup.jpg", 1, nil))
			})
			_, err := c.Search(context.Background(), "soup")
			require.ErrorIs(t, err, tc.wantErr)
			assert.Equal(t, tc.wantCalls, calls)
		})
	}
}

// The picture hosts that Commons used on 2026-12-23.
func TestCommons_KnowsThePictureHosts(t *testing.T) {
	for _, u := range []string{
		"https://thumb.wikimedia.org/wikipedia/commons/thumb/6/63/A.jpg/500px-A.jpg?utm_source=commons.wikimedia.org",
		"https://upload.wikimedia.org/wikipedia/commons/6/63/A.jpg",
	} {
		var p page
		raw, err := json.Marshal(commonsPage("", "File:A.jpg", 1, func(i obj) { i["thumburl"] = u }))
		require.NoError(t, err)
		require.NoError(t, json.Unmarshal(raw, &p))
		_, ok := NewCommons(http.DefaultClient).photoOf(p)
		assert.True(t, ok, u)
	}
}
