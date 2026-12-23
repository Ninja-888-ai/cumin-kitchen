package photosource

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/photo"
)

const (
	commonsAPI = "https://commons.wikimedia.org/w/api.php"

	// Wikimedia serves thumbnails in fixed widths only; these are two of them.
	optionWidth   = "500"
	downloadWidth = "1280"
	searchLimit   = "20"

	maxTitle = 300

	// Three of four searches were "too busy" when measured (2026-12-23) and
	// no other request did better; asking again is what helps.
	maxTries  = 10
	retryWait = 4 * time.Second
)

// imageOrigins are the hosts Commons serves pictures from: the thumbnails and
// the originals (for a picture smaller than the thumbnail asked for).
var imageOrigins = []string{"https://thumb.wikimedia.org/", "https://upload.wikimedia.org/"}

// Commons is the photo.Source for Wikimedia Commons. It needs no key.
type Commons struct {
	web
	api          string
	imageOrigins []string
	retryWait    time.Duration
}

// NewCommons constructs a Commons.
func NewCommons(hc *http.Client) *Commons {
	return &Commons{web: web{hc}, api: commonsAPI, imageOrigins: imageOrigins, retryWait: retryWait}
}

// Key implements photo.Source.
func (*Commons) Key() string { return "commons" }

type page struct {
	Title     string `json:"title"`
	Index     int    `json:"index"`
	ImageInfo []struct {
		Width          int    `json:"width"`
		Height         int    `json:"height"`
		Mime           string `json:"mime"`
		ThumbURL       string `json:"thumburl"`
		DescriptionURL string `json:"descriptionurl"`
		Meta           map[string]struct {
			Value any `json:"value"`
		} `json:"extmetadata"`
	} `json:"imageinfo"`
}

// Search implements photo.Source.
func (c *Commons) Search(ctx context.Context, query string) ([]photo.Photo, error) {
	return c.query(ctx, url.Values{
		"generator": {"search"}, "gsrnamespace": {"6"}, "gsrlimit": {searchLimit},
		"gsrsearch": {"filetype:bitmap " + query}, "iiurlwidth": {optionWidth},
	})
}

// Download implements photo.Source.
func (c *Commons) Download(ctx context.Context, title string) (*photo.Photo, []byte, error) {
	// "|" separates titles, so one title with it would ask for two files.
	if !strings.HasPrefix(title, "File:") || len(title) > maxTitle || strings.Contains(title, "|") {
		return nil, nil, domain.ErrInvalidInput
	}
	found, err := c.query(ctx, url.Values{"titles": {title}, "iiurlwidth": {downloadWidth}})
	if err != nil {
		return nil, nil, err
	}
	if len(found) == 0 {
		return nil, nil, fmt.Errorf("%w: photo", domain.ErrNotFound)
	}
	data, err := c.get(ctx, found[0].ThumbURL, maxImageBytes)
	if err != nil {
		return nil, nil, err
	}
	return &found[0], data, nil
}

func (c *Commons) query(ctx context.Context, params url.Values) ([]photo.Photo, error) {
	for k, v := range map[string]string{
		"action": "query", "format": "json", "formatversion": "2", "prop": "imageinfo",
		"iiprop": "url|size|mime|extmetadata", "iiextmetadatafilter": "Artist|LicenseShortName|LicenseUrl",
	} {
		params.Set(k, v)
	}
	var pages []page
	for try := 1; ; try++ {
		var busy bool
		var err error
		if pages, busy, err = c.pages(ctx, params); err == nil {
			break
		}
		if !busy || try == maxTries {
			return nil, err
		}
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(c.retryWait):
		}
	}
	slices.SortStableFunc(pages, func(a, b page) int { return cmp.Compare(a.Index, b.Index) })
	var out []photo.Photo
	for _, p := range pages {
		if ph, ok := c.photoOf(p); ok {
			out = append(out, ph)
		}
	}
	return out, nil
}

// pages makes one request; busy says that the same request can work a moment
// later.
func (c *Commons) pages(ctx context.Context, params url.Values) (_ []page, busy bool, _ error) {
	body, err := c.get(ctx, c.api+"?"+params.Encode(), maxAPIBytes)
	if err != nil {
		return nil, errors.Is(err, errTooMany), err
	}
	var res struct {
		// Commons reports its own errors with status 200.
		Error *struct {
			Code string `json:"code"`
		} `json:"error"`
		Query struct {
			Pages []page `json:"pages"`
		} `json:"query"`
	}
	if err := json.Unmarshal(body, &res); err != nil {
		return nil, false, fmt.Errorf("%w: %w", domain.ErrPhotoSourceFailed, err)
	}
	if res.Error != nil {
		return nil, strings.Contains(res.Error.Code, "busy"), fmt.Errorf("%w: %s", domain.ErrPhotoSourceFailed, res.Error.Code)
	}
	return res.Query.Pages, false, nil
}

// photoOf maps a page to a photo; false for a missing file, a format the
// image store cannot read and a picture without a license.
func (c *Commons) photoOf(p page) (photo.Photo, bool) {
	if len(p.ImageInfo) == 0 {
		return photo.Photo{}, false
	}
	info := p.ImageInfo[0]
	meta := func(name string) string {
		s, _ := info.Meta[name].Value.(string)
		return plain(s)
	}
	switch info.Mime {
	case "image/jpeg", "image/png", "image/webp":
	default:
		return photo.Photo{}, false
	}
	license := meta("LicenseShortName")
	if license == "" || !slices.ContainsFunc(c.imageOrigins, func(o string) bool { return strings.HasPrefix(info.ThumbURL, o) }) {
		return photo.Photo{}, false
	}
	return photo.Photo{
		ID: p.Title,
		Credit: photo.Credit{
			Source: "Wikimedia Commons", SourcePage: webLink(info.DescriptionURL), Title: p.Title,
			Author: short(meta("Artist")), License: license, LicenseURL: webLink(meta("LicenseUrl")),
		},
		ThumbURL: info.ThumbURL, Width: info.Width, Height: info.Height,
	}, true
}

var tagRE = regexp.MustCompile(`<[^>]*>`)

// plain is the text of an HTML snippet on one line.
func plain(s string) string {
	return strings.Join(strings.Fields(html.UnescapeString(tagRE.ReplaceAllString(s, " "))), " ")
}
