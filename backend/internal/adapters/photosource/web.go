// Package photosource finds free photos in public photo libraries.
package photosource

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
)

const (
	// Wikimedia refuses requests that do not name their program.
	userAgent = "Cumin/1.0 (personal recipe app)"

	maxAPIBytes   = 2 << 20
	maxImageBytes = 10 << 20
	maxAuthor     = 200
)

// errTooMany is a 429: the source wants fewer requests.
var errTooMany = errors.New("too many requests")

// web reads from a photo library.
type web struct{ http *http.Client }

func (w web) get(ctx context.Context, rawURL string, limit int64) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, fmt.Errorf("%w: bad address", domain.ErrPhotoSourceFailed)
	}
	req.Header.Set("User-Agent", userAgent)
	resp, err := w.http.Do(req)
	if err != nil {
		// Not the url.Error itself: it holds what the user searched.
		var ue *url.Error
		if errors.As(err, &ue) {
			err = ue.Err
		}
		return nil, fmt.Errorf("%w: %w", domain.ErrPhotoSourceFailed, err)
	}
	defer func() { _ = resp.Body.Close() }()
	switch resp.StatusCode {
	case http.StatusOK:
	case http.StatusTooManyRequests:
		return nil, fmt.Errorf("%w: %w", domain.ErrPhotoSourceFailed, errTooMany)
	case http.StatusNotFound:
		return nil, fmt.Errorf("%w: photo", domain.ErrNotFound)
	default:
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

// short cuts an author's name to a length that fits a credit.
func short(author string) string {
	if r := []rune(author); len(r) > maxAuthor {
		return string(r[:maxAuthor]) + "…"
	}
	return author
}

// webLink returns link when it is a web address, else "". Anyone can add a
// photo to a library, so its links are not trusted.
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
