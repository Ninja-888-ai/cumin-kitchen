package photo

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/food"
	"github.com/jaltszeimer/plantry/backend/internal/domain/llm"
)

type stub struct {
	food  *food.Food
	found []Photo
	query string

	searches  int
	searchErr error

	reply   string
	callErr error
	noAI    bool
	req     llm.Request
}

func (s *stub) Get(context.Context, int64) (*food.Food, error) {
	if s.food == nil {
		return nil, domain.ErrNotFound
	}
	return s.food, nil
}
func (*stub) SetImage(context.Context, int64, *string) error { return nil }
func (*stub) Key() string                                    { return "stub" }
func (s *stub) Search(_ context.Context, q string) ([]Photo, error) {
	s.query = q
	s.searches++
	return s.found, s.searchErr
}
func (*stub) Download(context.Context, string) (*Photo, []byte, error) { return nil, nil, nil }
func (s *stub) Current(context.Context) (llm.Client, string, error) {
	if s.noAI {
		return nil, "", llm.ErrProviderMissing
	}
	return s, "m", nil
}

func (*stub) Stream(context.Context, llm.Request, chan<- llm.Event) (*llm.Response, error) {
	return nil, errors.New("not used")
}

func (s *stub) Complete(_ context.Context, r llm.Request) (string, error) {
	s.req = r
	return s.reply, s.callErr
}

func service(s *stub) *Service { return NewService(Deps{Foods: s, Sources: []Source{s}, LLM: s}) }

func pic(title, author string, side int) Photo {
	return Photo{Credit: Credit{Title: title, Author: author}, Width: 2000, Height: side}
}

func titles(photos []Photo) string {
	out := make([]string, len(photos))
	for i, p := range photos {
		out[i] = p.Title
	}
	return strings.Join(out, " ")
}

func TestFind_DefaultQueryIsTheCleanName(t *testing.T) {
	for name, want := range map[string]string{
		"Lentil soup (Ann's, 2019) [big pot]": "Lentil soup",
		"Mom's dal: extra-hot!":               "dal extra hot",
		"Mom’s":                               "Mom’s food",
		"(Untitled)":                          "(Untitled)",
	} {
		s := &stub{food: &food.Food{Name: name}}
		got, err := service(s).Find(context.Background(), 1, "  ")
		require.NoError(t, err)
		assert.Equal(t, want, got.Query)
		assert.Equal(t, want, s.query)
		assert.NotNil(t, got.Photos)
	}
}

func TestFind_TypedQuery(t *testing.T) {
	s := &stub{}
	got, err := service(s).Find(context.Background(), 1, " red   lentil ")
	require.NoError(t, err)
	assert.Equal(t, "red lentil", got.Query)

	_, err = service(s).Find(context.Background(), 1, strings.Repeat("a", maxQuery+1))
	require.ErrorIs(t, err, domain.ErrInvalidInput)
	_, err = service(s).Find(context.Background(), 1, "")
	require.ErrorIs(t, err, domain.ErrNotFound)
}

func TestFind_AsksTheNextSourceAndKeepsTheAnswer(t *testing.T) {
	busy := &stub{searchErr: domain.ErrPhotoSourceFailed}
	small := &stub{found: []Photo{pic("tiny soup", "a", 100)}}
	good := &stub{found: []Photo{{ID: "7", Credit: Credit{Title: "soup"}, Width: 900, Height: 900}}}
	svc := NewService(Deps{Foods: busy, Sources: []Source{busy, small, good}})
	for _, q := range []string{"red soup", "Red  soup"} {
		got, err := svc.Find(context.Background(), 1, q)
		require.NoError(t, err)
		require.Len(t, got.Photos, 1)
		assert.Equal(t, "stub:7", got.Photos[0].Ref)
	}
	assert.Equal(t, 1, busy.searches)
	assert.Equal(t, 1, good.searches)

	// A failure and an answer without photos: there are no photos.
	got, err := NewService(Deps{Foods: busy, Sources: []Source{busy, small}}).Find(context.Background(), 1, "soup")
	require.NoError(t, err)
	assert.Empty(t, got.Photos)

	// Only failures are an error, and it is not kept.
	svc = NewService(Deps{Foods: busy, Sources: []Source{busy, busy}})
	busy.searches = 0
	for range 2 {
		_, err := svc.Find(context.Background(), 1, "soup")
		require.ErrorIs(t, err, domain.ErrPhotoSourceFailed)
	}
	assert.Equal(t, 4, busy.searches)
}

func TestChoose(t *testing.T) {
	got := choose("lentil cookies", []Photo{
		pic("bowl", "a", 900), pic("tiny lentil cookie", "b", minSide-1), pic("cookie", "c", 900),
		pic("lentil cookie 1", "d", 900), pic("lentil cookie 2", "d", 900), pic("lentil cookie 3", "d", 900),
		pic("x", "", 900), pic("y", "", 900), pic("z", "", 900),
	})
	assert.Equal(t, "lentil cookie 1 lentil cookie 2 cookie bowl x", titles(got))
}

func TestWords(t *testing.T) {
	s := &stub{
		food: &food.Food{Name: "Mom's special", Children: []food.FoodComponent{
			{ChildName: "lentils"}, {ChildName: "rice"}, {ChildName: "ghee"}, {ChildName: "cumin"}, {ChildName: "salt"},
		}},
		reply: "Here:\n```json\n[\"dal  rice\", \"Dal rice\", \"\", \"lentil soup\", \"curry\", \"food\"]\n```",
	}
	got, err := service(s).Words(context.Background(), 1)
	require.NoError(t, err)
	assert.Equal(t, []string{"dal rice", "lentil soup", "curry"}, got)
	assert.Equal(t, "Recipe: Mom's special\nMain ingredients: lentils, rice, ghee, cumin", s.req.Messages[0].Content[0].Text)
}

func TestWords_Errors(t *testing.T) {
	f := &food.Food{Name: "Dal"}
	for name, c := range map[string]struct {
		s    *stub
		want error
	}{
		"no recipe":    {&stub{}, domain.ErrNotFound},
		"no assistant": {&stub{food: f, noAI: true}, domain.ErrAIProviderMissing},
		"call failed":  {&stub{food: f, callErr: errors.New("down")}, domain.ErrAIProviderFailed},
		"no list":      {&stub{food: f, reply: "dal"}, domain.ErrAIProviderFailed},
		"broken list":  {&stub{food: f, reply: "[dal]"}, domain.ErrAIProviderFailed},
	} {
		t.Run(name, func(t *testing.T) {
			_, err := service(c.s).Words(context.Background(), 1)
			assert.ErrorIs(t, err, c.want)
		})
	}
}
