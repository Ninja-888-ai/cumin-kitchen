// Package commons finds free photos on Wikimedia Commons. It needs no key.
package commons

import (
	"cmp"
	"context"
	"encoding/json"
	"fmt"
	"html"
	"io"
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
	apiURL = "https://commons.wikimedia.org/w/api.php"
	// Wikimedia refuses requests that do not name their program.
	userAgent = "Cumin/1.0 (personal recipe app)"

	// Wikimedia serves thumbnails in fixed widths only; these are two of them.
	optionWidth   = "500"
	downloadWidth = "1280"
	searchLimit   = "20"

	maxAPIBytes   = 2 << 20
	maxImageBytes = 10 << 20
	maxTitle      = 300
	maxAuthor     = 200

	// A busy search often answers a moment later.
	maxTries  = 3
	retryWait = time.Second
)

// imageOrigins are the hosts Commons serves pictures from: the thumbnails and
// the originals (for a picture smaller than the thumbnail asked for).
var imageOrigins = []string{"https://thumb.wikimedia.org/", "https://upload.wikimedia.org/"}

// Client is the photo.Source for Wikimedia Commons.
type Client struct {
	http         *http.Client
	api          string
	imageOrigins []string
	retryWait    time.Duration
}

// New constructs a Client.
func New(hc *http.Client) *Client {
	return &Client{http: hc, api: apiURL, imageOrigins: imageOrigins, retryWait: retryWait}
}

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
func (c *Client) Search(ctx context.Context, query string) ([]photo.Photo, error) {
	return c.query(ctx, url.Values{
		"generator": {"search"}, "gsrnamespace": {"6"}, "gsrlimit": {searchLimit},
		"gsrsearch": {"filetype:bitmap " + query}, "iiurlwidth": {optionWidth},
	})
}

// Download implements photo.Source.
func (c *Client) Download(ctx context.Context, title string) (*photo.Photo, []byte, error) {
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

func (c *Client) query(ctx context.Context, params url.Values) ([]photo.Photo, error) {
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
		case <-time.After(c.retryWait * time.Duration(try)):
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
func (c *Client) pages(ctx context.Context, params url.Values) (_ []page, busy bool, _ error) {
	body, err := c.get(ctx, c.api+"?"+params.Encode(), maxAPIBytes)
	if err != nil {
		return nil, false, err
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
func (c *Client) photoOf(p page) (photo.Photo, bool) {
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
	author := []rune(meta("Artist"))
	if len(author) > maxAuthor {
		author = append(author[:maxAuthor], '…')
	}
	return photo.Photo{
		Credit: photo.Credit{
			Source: "Wikimedia Commons", SourcePage: webLink(info.DescriptionURL), Title: p.Title,
			Author: string(author), License: license, LicenseURL: webLink(meta("LicenseUrl")),
		},
		ThumbURL: info.ThumbURL, Width: info.Width, Height: info.Height,
	}, true
}

func (c *Client) get(ctx context.Context, rawURL string, limit int64) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", domain.ErrPhotoSourceFailed, err)
	}
	req.Header.Set("User-Agent", userAgent)
	resp, err := c.http.Do(req)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", domain.ErrPhotoSourceFailed, err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("%w: status %d", domain.ErrPhotoSourceFailed, resp.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil {
		return nil, fmt.Errorf("%w: %w", domain.ErrPhotoSourceFailed, err)
	}
	if int64(len(data)) > limit {
		return nil, fmt.Errorf("%w: more than %d bytes", domain.ErrPhotoSourceFailed, limit)
	}
	return data, nil
}

var tagRE = regexp.MustCompile(`<[^>]*>`)

// plain is the text of an HTML snippet on one line.
func plain(s string) string {
	return strings.Join(strings.Fields(html.UnescapeString(tagRE.ReplaceAllString(s, " "))), " ")
}

// webLink returns link when it is a web address, else "". Anyone can edit a
// Commons page, so its links are not trusted.
func webLink(link string) string {
	if strings.HasPrefix(link, "//") {
		link = "https:" + link
	}
	u, err := url.Parse(link)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" {
		return ""
	}
	return u.String()
}
