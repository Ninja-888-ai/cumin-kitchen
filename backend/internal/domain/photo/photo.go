// Package photo finds a free photo for a recipe and saves it with the name of
// its author and its license.
package photo

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/airun"
	"github.com/jaltszeimer/plantry/backend/internal/domain/food"
	"github.com/jaltszeimer/plantry/backend/internal/domain/llm"
)

const (
	maxOptions   = 5
	maxPerAuthor = 2
	minSide      = 400 // px; a smaller picture looks bad on the recipe page
	maxQuery     = 100 // characters
)

// Credit says who made a photo and under which license.
type Credit struct {
	Source     string `json:"source"`
	SourcePage string `json:"source_page"`
	Title      string `json:"title"`
	Author     string `json:"author"` // "" when the source names nobody
	License    string `json:"license"`
	LicenseURL string `json:"license_url"`
}

// Photo is one picture at the source.
type Photo struct {
	Credit
	ThumbURL string
	Width    int
	Height   int
}

// Source is a library of free photos.
type Source interface {
	// Search returns photos for query, the best match first.
	Search(ctx context.Context, query string) ([]Photo, error)
	// Download returns the photo with that title and its bytes. A title the
	// source does not know is domain.ErrNotFound.
	Download(ctx context.Context, title string) (*Photo, []byte, error)
}

// Foods is the part of the food service a photo needs.
type Foods interface {
	Get(ctx context.Context, id int64) (*food.Food, error)
	SetImage(ctx context.Context, id int64, path *string) error
}

// Images stores the picture file of a food.
type Images interface {
	SaveUpload(ctx context.Context, r io.Reader, category string, id int64) (string, error)
}

// Credits stores the credit of a food's photo. Setting another image on the
// food removes the credit.
type Credits interface {
	Get(ctx context.Context, foodID int64) (*Credit, error) // nil without one
	Insert(ctx context.Context, foodID int64, c Credit) error
}

// Deps are the ports of Service.
type Deps struct {
	Source   Source
	Foods    Foods
	Images   Images
	Credits  Credits
	Tx       domain.Transactor
	LLM      llm.Resolver
	Recorder *airun.Recorder
}

// Service finds and saves recipe photos.
type Service struct{ d Deps }

// NewService constructs a Service.
func NewService(d Deps) *Service { return &Service{d: d} }

// Options is the answer to one search.
type Options struct {
	Query  string
	Photos []Photo
}

// Find returns up to five photos for query, or for the recipe's name when
// query is empty.
func (s *Service) Find(ctx context.Context, foodID int64, query string) (*Options, error) {
	query = strings.Join(strings.Fields(query), " ")
	if utf8.RuneCountInString(query) > maxQuery {
		return nil, domain.ErrInvalidInput
	}
	if query == "" {
		f, err := s.d.Foods.Get(ctx, foodID)
		if err != nil {
			return nil, err
		}
		query = nameQuery(f.Name)
	}
	found, err := s.d.Source.Search(ctx, query)
	if err != nil {
		return nil, err
	}
	return &Options{Query: query, Photos: choose(query, found)}, nil
}

// Pick saves the photo with that title as the food's image, with its credit.
// Only the title comes from the browser: the source says where the file is
// and who made it.
func (s *Service) Pick(ctx context.Context, foodID int64, title string) (string, error) {
	if _, err := s.d.Foods.Get(ctx, foodID); err != nil {
		return "", err
	}
	p, data, err := s.d.Source.Download(ctx, title)
	if err != nil {
		return "", err
	}
	path, err := s.d.Images.SaveUpload(ctx, bytes.NewReader(data), "foods", foodID)
	if err != nil {
		return "", fmt.Errorf("%w: %w", domain.ErrPhotoSourceFailed, err)
	}
	err = s.d.Tx.InTx(ctx, func(ctx context.Context) error {
		if err := s.d.Foods.SetImage(ctx, foodID, &path); err != nil {
			return err
		}
		return s.d.Credits.Insert(ctx, foodID, p.Credit)
	})
	if err != nil {
		return "", err
	}
	return path, nil
}

// CreditOf returns the credit of the food's photo, nil without one.
func (s *Service) CreditOf(ctx context.Context, foodID int64) (*Credit, error) {
	return s.d.Credits.Get(ctx, foodID)
}

var (
	bracketsRE = regexp.MustCompile(`\([^)]*\)|\[[^\]]*\]`)
	wordRE     = regexp.MustCompile(`\p{L}+(?:['’]\p{L}+)*`)
)

// nameQuery is a recipe name as search words: no brackets, no names of people
// ("Mom's dal" finds dolphins), no punctuation (the source reads some of it as
// search commands).
func nameQuery(name string) string {
	words := wordRE.FindAllString(bracketsRE.ReplaceAllString(name, " "), -1)
	if dish := slices.DeleteFunc(slices.Clone(words), possessive); len(dish) > 0 {
		words = dish
	}
	q := strings.Join(words, " ")
	if q == "" {
		q = name
	}
	if r := []rune(q); len(r) > maxQuery {
		q = string(r[:maxQuery])
	}
	return q
}

// possessive says whether word is an English possessive ("Mom's").
func possessive(word string) bool {
	return strings.HasSuffix(word, "'s") || strings.HasSuffix(word, "’s")
}

// choose keeps up to maxOptions photos that are large enough, at most
// maxPerAuthor of one author, those with the query's words in the title first.
func choose(query string, found []Photo) []Photo {
	words := stems(query)
	score := func(p Photo) int {
		title, n := strings.ToLower(p.Title), 0
		for _, w := range words {
			if strings.Contains(title, w) {
				n++
			}
		}
		return n
	}
	found = slices.Clone(found)
	slices.SortStableFunc(found, func(a, b Photo) int { return score(b) - score(a) })
	out := []Photo{}
	perAuthor := map[string]int{}
	for _, p := range found {
		if min(p.Width, p.Height) < minSide || (p.Author != "" && perAuthor[p.Author] == maxPerAuthor) {
			continue
		}
		perAuthor[p.Author]++
		if out = append(out, p); len(out) == maxOptions {
			break
		}
	}
	return out
}

// stems are the query's words of three letters or more, cut to five so that
// "cookies" finds "cookie".
func stems(query string) []string {
	var out []string
	for _, w := range wordRE.FindAllString(strings.ToLower(query), -1) {
		if r := []rune(w); len(r) > 5 {
			w = string(r[:5])
		} else if len(r) < 3 {
			continue
		}
		out = append(out, w)
	}
	return out
}

// aiError reports an AI failure as the assistant's own error.
func aiError(err error) error {
	switch {
	case errors.Is(err, llm.ErrProviderMissing):
		return domain.ErrAIProviderMissing
	case llm.FailureOf(err) == llm.FailureKeyRejected:
		return fmt.Errorf("%w: %w", domain.ErrAIKeyRejected, err)
	default:
		return fmt.Errorf("%w: %w", domain.ErrAIProviderFailed, err)
	}
}
