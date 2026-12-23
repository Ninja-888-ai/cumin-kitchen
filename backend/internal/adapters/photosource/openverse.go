package photosource

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"strings"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/photo"
)

const (
	openverseAPI = "https://api.openverse.org/v1/images/"
	// Without the licenses that forbid changes (ND): the app resizes a photo.
	openverseLicenses = "by,by-sa,by-nc,by-nc-sa,cc0,pdm"
)

// Openverse is the photo.Source for openverse.org, mostly photos from Flickr.
// Without a key it allows 10 new searches a day (measured 2026-12-23).
type Openverse struct {
	web
	api string
}

// NewOpenverse constructs an Openverse.
func NewOpenverse(hc *http.Client) *Openverse { return &Openverse{web: web{hc}, api: openverseAPI} }

// Key implements photo.Source.
func (*Openverse) Key() string { return "openverse" }

type openverseImage struct {
	ID             string `json:"id"`
	Title          string `json:"title"`
	Creator        string `json:"creator"`
	License        string `json:"license"`
	LicenseVersion string `json:"license_version"`
	LicenseURL     string `json:"license_url"`
	LandingURL     string `json:"foreign_landing_url"`
	Source         string `json:"source"`
	Width          int    `json:"width"`
	Height         int    `json:"height"`
}

// Search implements photo.Source.
func (o *Openverse) Search(ctx context.Context, query string) ([]photo.Photo, error) {
	body, err := o.get(ctx, o.api+"?"+url.Values{
		"q": {query}, "page_size": {"20"}, "license": {openverseLicenses}, "category": {"photograph"},
	}.Encode(), maxAPIBytes)
	if err != nil {
		return nil, err
	}
	var res struct {
		Results []openverseImage `json:"results"`
	}
	if err := json.Unmarshal(body, &res); err != nil {
		return nil, fmt.Errorf("%w: %w", domain.ErrPhotoSourceFailed, err)
	}
	var out []photo.Photo
	for _, i := range res.Results {
		if uuidRE.MatchString(i.ID) && i.License != "" {
			out = append(out, o.photoOf(i))
		}
	}
	return out, nil
}

var uuidRE = regexp.MustCompile(`^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`)

// Download implements photo.Source. The picture comes through Openverse, so
// the app never fetches an address of another site.
func (o *Openverse) Download(ctx context.Context, id string) (*photo.Photo, []byte, error) {
	if !uuidRE.MatchString(id) {
		return nil, nil, domain.ErrInvalidInput
	}
	body, err := o.get(ctx, o.api+id+"/", maxAPIBytes)
	if err != nil {
		return nil, nil, err
	}
	var i openverseImage
	if err := json.Unmarshal(body, &i); err != nil {
		return nil, nil, fmt.Errorf("%w: %w", domain.ErrPhotoSourceFailed, err)
	}
	i.ID = id
	p := o.photoOf(i)
	data, err := o.get(ctx, p.ThumbURL+"?full_size=true", maxImageBytes)
	if err != nil {
		// Too large, or the original is gone: the small one is good enough.
		data, err = o.get(ctx, p.ThumbURL, maxImageBytes)
	}
	if err != nil {
		return nil, nil, err
	}
	return &p, data, nil
}

func (o *Openverse) photoOf(i openverseImage) photo.Photo {
	return photo.Photo{
		ID: i.ID,
		Credit: photo.Credit{
			Source: sourceName(i.Source), SourcePage: webLink(i.LandingURL), Title: i.Title,
			Author: short(i.Creator), License: licenseName(i.License, i.LicenseVersion), LicenseURL: webLink(i.LicenseURL),
		},
		ThumbURL: o.api + i.ID + "/thumb/", Width: i.Width, Height: i.Height,
	}
}

func sourceName(source string) string {
	switch source {
	case "":
		return "Openverse"
	case "flickr":
		return "Flickr"
	case "wikimedia":
		return "Wikimedia Commons"
	}
	return source
}

func licenseName(license, version string) string {
	name := "CC " + strings.ToUpper(license)
	switch license {
	case "pdm":
		return "Public domain"
	case "cc0":
		name = "CC0"
	}
	return strings.TrimSpace(name + " " + version)
}
