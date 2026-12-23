package photo

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/airun"
	"github.com/jaltszeimer/plantry/backend/internal/domain/llm"
)

// WordsPromptVersion identifies the prompt for search words. Bump it on every
// change to wordsSystemPrompt or the user message.
const WordsPromptVersion = "photo-words-v1"

const (
	maxWords       = 3  // phrases
	maxPhrase      = 60 // characters
	wordsFoodLines = 4  // ingredients that tell the model what the dish is
)

const wordsSystemPrompt = `You give search words for a photo of a finished dish. Output only a JSON array of 3 strings: no prose, no markdown. Each string is a plain English dish name of 1 to 4 words that a photo library would have. Drop family names, people, places and notes. Start with the closest name and end with the most general one.`

// Words asks the assistant for other search words for the recipe, for a name
// that finds nothing ("Mom's Sunday special").
func (s *Service) Words(ctx context.Context, foodID int64) (_ []string, err error) {
	f, err := s.d.Foods.Get(ctx, foodID)
	if err != nil {
		return nil, err
	}
	if s.d.LLM == nil {
		return nil, domain.ErrAIProviderMissing
	}
	client, model, err := s.d.LLM.Current(ctx)
	if err != nil {
		return nil, aiError(err)
	}
	if s.d.Recorder != nil {
		var run *airun.Run
		ctx, run = s.d.Recorder.Start(ctx, airun.Start{Kind: airun.KindLookup, PromptVersion: WordsPromptVersion})
		defer func() {
			status := airun.StatusOK
			switch {
			case ctx.Err() != nil:
				status = airun.StatusCancelled
			case err != nil:
				status = airun.StatusError
			}
			run.Finish(ctx, status, "")
		}()
	}
	var foods []string
	for _, c := range f.Children {
		if len(foods) == wordsFoodLines {
			break
		}
		foods = append(foods, c.ChildName)
	}
	reply, err := client.Complete(ctx, llm.Request{
		Model: model, System: wordsSystemPrompt, MaxTokens: 2048, Effort: "low",
		Messages: []llm.Message{{Role: llm.RoleUser, Content: []llm.ContentBlock{{
			Type: llm.ContentTypeText,
			Text: "Recipe: " + f.Name + "\nMain ingredients: " + strings.Join(foods, ", "),
		}}}},
	})
	if err != nil {
		return nil, aiError(err)
	}
	return parseWords(reply)
}

// parseWords reads the JSON array in reply, also with text around it.
func parseWords(reply string) ([]string, error) {
	from, to := strings.Index(reply, "["), strings.LastIndex(reply, "]")
	var raw []string
	if from < 0 || to < from {
		return nil, fmt.Errorf("%w: no list in the reply", domain.ErrAIProviderFailed)
	}
	if err := json.Unmarshal([]byte(reply[from:to+1]), &raw); err != nil {
		return nil, fmt.Errorf("%w: %w", domain.ErrAIProviderFailed, err)
	}
	out := []string{}
	seen := map[string]bool{}
	for _, w := range raw {
		w = strings.Join(strings.Fields(w), " ")
		if w == "" || utf8.RuneCountInString(w) > maxPhrase || seen[strings.ToLower(w)] {
			continue
		}
		seen[strings.ToLower(w)] = true
		if out = append(out, w); len(out) == maxWords {
			break
		}
	}
	return out, nil
}
