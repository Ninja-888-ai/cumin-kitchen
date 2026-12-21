package planning

import (
	"context"
	"fmt"
	"slices"
	"strings"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/food"
)

// On hand (Cumin Kitchen): the ingredients the household already has when it
// generates a week. They are a preference, never a filter: among recipes the
// rules rank equal so far (variety, the replaced plates, complete nutrition),
// one that uses more on-hand ingredients the plan does not use yet comes
// first, so the plan spreads over what is there instead of one ingredient
// winning every cook. The saved note says which were used and which not.

// MaxOnHand bounds the on-hand list of one generation.
const MaxOnHand = 50

// onHandNames validates a request's on-hand ids (existing ingredients, no
// recipes, at most MaxOnHand) and returns them with their names.
func (s *Service) onHandNames(ctx context.Context, ids []int64) (map[int64]string, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	if len(ids) > MaxOnHand {
		return nil, fmt.Errorf("%w: more than %d on-hand ingredients", domain.ErrInvalidInput, MaxOnHand)
	}
	uniq := slices.Clone(ids)
	slices.Sort(uniq)
	uniq = slices.Compact(uniq)
	for _, id := range uniq {
		if id <= 0 {
			return nil, fmt.Errorf("%w: on-hand id %d", domain.ErrInvalidInput, id)
		}
	}
	foods, err := s.d.FoodRows.LookupByIDs(ctx, uniq)
	if err != nil {
		return nil, fmt.Errorf("on hand: %w", err)
	}
	out := make(map[int64]string, len(uniq))
	for _, id := range uniq {
		f, ok := foods[id]
		if !ok || f == nil || f.Kind != food.KindLeaf {
			return nil, fmt.Errorf("%w: on-hand id %d is no ingredient", domain.ErrInvalidInput, id)
		}
		out[id] = f.Name
	}
	return out, nil
}

// onHandNew is how many of the on-hand ingredients f uses that the plan does
// not use yet (a key of pickMain: more first).
func (h *planner) onHandNew(f FoodFacts) int {
	n := 0
	for id := range h.in.OnHand {
		if f.uses(id) && !h.onHandUsed[id] {
			n++
		}
	}
	return n
}

// uses reports whether the recipe f has the leaf id among its ingredients,
// a to-taste line included.
func (f FoodFacts) uses(id int64) bool {
	if f.Contains != nil {
		return f.Contains[id]
	}
	return f.Leaves[id] > 0
}

// markOnHand records the on-hand ingredients a cooked recipe uses.
func (h *planner) markOnHand(foodID int64) {
	if len(h.in.OnHand) == 0 {
		return
	}
	if h.onHandUsed == nil {
		h.onHandUsed = map[int64]bool{}
	}
	for id := range h.in.OnHand {
		if h.s.Foods[foodID].uses(id) {
			h.onHandUsed[id] = true
		}
	}
}

// onHandLines say, from the final plan, which on-hand ingredients its dishes
// use and which none of them does.
func onHandLines(in ChooseInput, merged State, lang string) []string {
	if len(in.OnHand) == 0 {
		return nil
	}
	target := map[cellID]bool{}
	for _, c := range in.Target.Cells {
		target[idOf(c)] = true
	}
	used := map[int64]bool{}
	for _, p := range merged.Plates {
		if !target[idOf(p.Cell())] {
			continue
		}
		for _, c := range p.Components {
			if _, ok := in.OnHand[c.FoodID]; ok {
				used[c.FoodID] = true
			}
			for id := range in.OnHand {
				if merged.Foods[c.FoodID].uses(id) {
					used[id] = true
				}
			}
		}
	}
	var yes, no []string
	for id, name := range in.OnHand {
		if used[id] {
			yes = append(yes, name)
		} else {
			no = append(no, name)
		}
	}
	slices.Sort(yes)
	slices.Sort(no)
	w := onHandTexts[lang]
	var out []string
	if len(yes) > 0 {
		out = append(out, fmt.Sprintf(w[0], strings.Join(yes, ", ")))
	}
	if len(no) > 0 {
		out = append(out, fmt.Sprintf(w[1], strings.Join(no, ", ")))
	}
	return out
}

var onHandTexts = map[string][2]string{
	"en": {"Uses what you have: %s.", "No recipe this week uses: %s."},
	"de": {"Verwendet, was da ist: %s.", "Kein Rezept dieser Woche verwendet: %s."},
}
