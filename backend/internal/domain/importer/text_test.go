package importer_test

import (
	"context"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/jaltszeimer/plantry/backend/internal/adapters/fake"
	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/importer"
)

const copiedText = `Tomato Rice
Ingredients
2 cups rice
1.5 tbsp olive oil
Salt

Method
Fry the rice. Add water and cook for 15 minutes.`

func TestService_Extract_Text(t *testing.T) {
	reply := `{"name":"Tomato Rice","servings":null,"image_url":"https://made.up/x.jpg",
		"instructions":["Fry the rice.","Add water and cook for 15 minutes."],
		"ingredient_lines":["2 cups rice","2.5 tbsp olive oil","Salt"],"tags":["rice"],"language":"en"}`
	svc, db := newRecordedImport(t, textTurn(reply, "end_turn", 10, 5))

	d, err := svc.Extract(context.Background(), importer.ExtractInput{Text: copiedText})
	require.NoError(t, err)
	assert.Equal(t, "Tomato Rice", d.Name)
	assert.Equal(t, "llm", d.ExtractMethod)
	assert.Empty(t, d.SourceURL)
	assert.Empty(t, d.ImageURL, "copied text has no picture")
	assert.InDelta(t, 4, d.ReferencePortions, 0, "stand-in for unnamed servings")
	assert.Equal(t, []string{"rice", importer.ServingsMissingTag}, d.Tags)
	require.Len(t, d.Ingredients, 3)
	assert.Empty(t, d.Ingredients[0].Warning)
	assert.Equal(t, importer.WarningNotInText, d.Ingredients[1].Warning, "the text says 1.5, not 2.5")
	assert.Empty(t, d.Ingredients[2].Warning)
	assert.True(t, d.Ingredients[2].ToTaste)
	assert.Equal(t, importer.TextPromptVersion, onlyImportRun(t, db).promptVersion)
}

func TestService_Extract_TextKeepsNamedServings(t *testing.T) {
	svc, _ := newRecordedImport(t, textTurn(
		`{"name":"Rice","servings":6,"instructions":["Cook."],"ingredient_lines":["2 cups rice"]}`, "end_turn", 1, 1))
	d, err := svc.Extract(context.Background(), importer.ExtractInput{Text: "Rice, serves 6\n2 CUPS  rice\nCook."})
	require.NoError(t, err)
	assert.InDelta(t, 6, d.ReferencePortions, 0)
	assert.NotContains(t, d.Tags, importer.ServingsMissingTag)
	assert.Empty(t, d.Ingredients[0].Warning, "case and spacing do not count")
}

func TestService_Extract_TextErrors(t *testing.T) {
	ctx := context.Background()
	noRecipe, _ := newRecordedImport(t, textTurn(`{"not_a_recipe": true}`, "end_turn", 1, 1))
	noLines, _ := newRecordedImport(t, textTurn(`{"name":"X","ingredient_lines":[]}`, "end_turn", 1, 1))
	badJSON, _ := newRecordedImport(t, []fake.Turn{textTurn("no", "max_tokens", 1, 1), textTurn("no", "end_turn", 1, 1)}...)
	noAI := importer.NewService(nil, stubExtractor{}, nil, nil, nil)

	for _, tc := range []struct {
		name string
		svc  *importer.Service
		in   importer.ExtractInput
		want error
	}{
		{"not a recipe", noRecipe, importer.ExtractInput{Text: "Hello"}, domain.ErrImportTextNoRecipe},
		{"no ingredients", noLines, importer.ExtractInput{Text: "Hello"}, domain.ErrImportTextNoRecipe},
		{"unreadable reply", badJSON, importer.ExtractInput{Text: "Hello"}, domain.ErrImportLLMFailed},
		{"no assistant", noAI, importer.ExtractInput{Text: "Hello"}, domain.ErrImportTextNoAI},
		{"blank", noAI, importer.ExtractInput{Text: " \n"}, domain.ErrInvalidInput},
		{"two sources", noAI, importer.ExtractInput{Text: "Hello", HTML: "<html>"}, domain.ErrInvalidInput},
	} {
		t.Run(tc.name, func(t *testing.T) {
			_, err := tc.svc.Extract(ctx, tc.in)
			require.ErrorIs(t, err, tc.want)
		})
	}
}
