package importer

import (
	"context"
	"errors"
	"regexp"
	"slices"
	"strings"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
)

// TextPromptVersion identifies the prompt for copied text. Bump it on every
// change to textSystemPrompt or buildTextPrompt.
const TextPromptVersion = "text-v1"

// ServingsMissingTag marks a recipe whose source names no servings; its
// portions are then defaultTextPortions, a stand-in the plan asks about. The
// frontend has the same tag (lib/recipes/servings.ts).
const ServingsMissingTag = "servings missing"

// defaultTextPortions stands in for servings the text does not name.
const defaultTextPortions = 4

// WarningNotInText marks an ingredient line the LLM returned that the copied
// text does not have in these words: a changed amount or an invented food.
const WarningNotInText = "not_in_text"

const textSystemPrompt = `You turn a recipe that a user copied as plain text into one JSON object. Output only that object: no prose, no markdown, no backticks. Copy, never invent. If the text does not contain a recipe, output {"not_a_recipe": true}.`

func buildTextPrompt(text string) string {
	return `Extract the recipe from this text.

Rules:
- ingredient_lines: copy every ingredient line word for word, with its amount and unit, one ingredient per item. Join a line that is broken in the middle. If a line has no amount, leave it without one. Leave out headings such as "For the sauce".
- instructions: copy the steps word for word, one step per item.
- servings, prep_minutes, cook_minutes: null when the text does not say.
- Leave out ads, ratings, comments and nutrition facts.

Schema:
{
  "name": string,
  "description": string,
  "prep_minutes": number|null,
  "cook_minutes": number|null,
  "servings": number|null,
  "instructions": string[],
  "ingredient_lines": string[],
  "tags": string[],
  "language": "de"|"en"
}

Text:
` + text
}

// textSource wraps copied text in its prompt. Line breaks stay: they separate
// the ingredients. The effort is low because copying needs no long thinking,
// and a local model would spend minutes on it.
func textSource(text string) llmSource {
	sent := truncateMiddle(text, htmlBodyLimit)
	return llmSource{
		version: TextPromptVersion, system: textSystemPrompt, prompt: buildTextPrompt(sent),
		bytes: len(text), stripped: len(text), sent: len(sent), maxTokens: 8192, effort: "low",
	}
}

// extractText reads a recipe from copied text with the LLM.
func (s *Service) extractText(ctx context.Context, in ExtractInput) (*Draft, error) {
	text := strings.TrimSpace(in.Text)
	if text == "" {
		return nil, domain.ErrInvalidInput
	}
	rec, err := s.llmExtract(ctx, textSource(text))
	switch {
	case errors.Is(err, domain.ErrAIProviderMissing):
		return nil, &ExtractError{Stage: StageFallback, Err: domain.ErrImportTextNoAI}
	case errors.Is(err, domain.ErrImportNoRecipe):
		return nil, &ExtractError{Stage: StageFallback, Err: domain.ErrImportTextNoRecipe}
	case err != nil:
		return nil, &ExtractError{Stage: StageFallback, Err: err}
	case len(rec.RecipeIngredient) == 0:
		return nil, &ExtractError{Stage: StageFallback, Err: domain.ErrImportTextNoRecipe}
	}
	rec.Image = nil // the text has no picture; a link here would be made up
	d := s.draftOf(ctx, rec, "", "llm", nil, "", in.Match)
	if rec.RecipeYieldNumber <= 0 {
		d.ReferencePortions = defaultTextPortions
		if !slices.Contains(d.Tags, ServingsMissingTag) {
			d.Tags = append(d.Tags, ServingsMissingTag)
		}
	}
	markNotInText(d.Ingredients, text)
	return d, nil
}

// wordRE finds words and numbers; "1.5" and "1/2" are two numbers each.
var wordRE = regexp.MustCompile(`\p{L}+|\p{N}+`)

func words(s string) []string { return wordRE.FindAllString(strings.ToLower(s), -1) }

// markNotInText sets WarningNotInText on each line whose words do not stand
// next to each other in text. A line with another warning keeps it.
func markNotInText(lines []DraftIngredient, text string) {
	have := " " + strings.Join(words(text), " ") + " "
	for i := range lines {
		want := " " + strings.Join(words(lines[i].RawText), " ") + " "
		if lines[i].Warning == "" && !strings.Contains(have, want) {
			lines[i].Warning = WarningNotInText
		}
	}
}
