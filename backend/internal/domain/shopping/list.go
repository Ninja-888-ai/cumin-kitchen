// Package shopping derives the shopping list of a date range from cook
// sessions and leaf plate components (spec §7.7, Phase 2 B6) and sorts it
// into store sections (D18).
package shopping

import (
	"cmp"
	"context"
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/food"
	"github.com/jaltszeimer/plantry/backend/internal/domain/plate"
	"github.com/jaltszeimer/plantry/backend/internal/domain/settings"
	"github.com/jaltszeimer/plantry/backend/internal/domain/slot"
	"github.com/jaltszeimer/plantry/backend/internal/domain/units"
	"github.com/jaltszeimer/plantry/backend/internal/domain/window"
)

// maxDepth guards the tree walk against pathological recursion.
const maxDepth = 16

// LeafUse is a leaf component on a plate: its per-eater quantity and the
// plate's cell, eaters and state.
type LeafUse struct {
	FoodID      int64
	Date        time.Time
	SlotID      int64
	Eaters      float64
	Amount      float64
	Unit        string
	Grams       float64
	GramsSource string
}

// Source loads what a range buys for.
type Source interface {
	// SessionsCooking returns the sessions with cook_date in [from, to],
	// pinned or not.
	SessionsCooking(ctx context.Context, from, to time.Time) ([]plate.CookSession, error)
	// LeafUses returns the leaf components on plates dated in [from, to],
	// pinned or not.
	LeafUses(ctx context.Context, from, to time.Time) ([]LeafUse, error)
}

// List is a shopping list: the non-empty sections in walk order and the
// number of items.
type List struct {
	Sections []Section
	Count    int
}

// Section is one store section's items, sorted by name.
type Section struct {
	Section food.ShopSection
	Items   []Item
}

// Item is one purchase line. LineID stays fixed across changes in amount,
// display unit, recipe, section and date. A food can have several lines.
type Item struct {
	LineID     string
	FoodID     int64
	Name       string
	TotalGrams float64 // zero for an unweighed volume or to taste
	Display    units.Quantity
	Buy        *units.Quantity
	UsedIn     []Use
	// ToTaste: only "to taste" lines need it (MATCH-6); listed without an
	// amount (Display is zero).
	ToTaste bool
}

// Use is what an item is bought for: a session (its recipe and cook cell)
// or, with SessionID nil, a leaf component (the leaf and its plate's cell).
type Use struct {
	SessionID *int64
	FoodID    int64
	FoodName  string
	Date      time.Time
	SlotID    int64
}

// Slots lists time slots (their sort order gives the cell order, D12).
type Slots interface {
	List(ctx context.Context, activeOnly bool) ([]slot.TimeSlot, error)
}

// Deps are the service's dependencies.
type Deps struct {
	Source   Source
	Foods    food.TreeReader
	Settings plate.SettingsReader
	Slots    Slots
}

// Service builds shopping lists.
type Service struct{ d Deps }

// NewService creates a shopping list service.
func NewService(d Deps) *Service { return &Service{d: d} }

// Range is a shopping range and the plan window it belongs to.
type Range struct {
	From, To time.Time
	Window   window.Window
}

// Range resolves the range to shop for as of today. With r nil it is the
// default, ShoppingDefault: the window holding today, the next one on its
// last day (plan.anchor is not read). Otherwise it is r's dates in the window
// containing r.From.
func (s *Service) Range(ctx context.Context, r *Range, today time.Time) (Range, error) {
	sd, err := plate.IntSetting(ctx, s.d.Settings, settings.KeyPlanShoppingDay)
	if err != nil {
		return Range{}, err
	}
	if r != nil {
		return Range{From: r.From, To: r.To, Window: window.Containing(r.From, sd)}, nil
	}
	w, from, to := window.ShoppingDefault(today, sd)
	return Range{From: from, To: to, Window: w}, nil
}

func linePrefix(foodID int64) string { return fmt.Sprintf("food:%d:", foodID) }

// ValidLineID reports whether a shopping preference names a line of this food.
func ValidLineID(foodID int64, id string) bool {
	bucket, ok := strings.CutPrefix(id, linePrefix(foodID))
	if !ok {
		return false
	}
	if bucket == "mass" || bucket == "taste" {
		return true
	}
	unit, ok := strings.CutPrefix(bucket, "unit:")
	return ok && unit != "" && units.Normalize(unit) == unit
}

// Each line has a food and a compatible unit. Only a recorded conversion
// can put a volume on the weight line. In particular, "default" is exact
// for lb and oz but is not evidence of a density. Counts stay countable.
func lineQuantity(ch food.FoodComponent, factor float64) (bucket string, q units.Quantity, weight float64) {
	if ch.ToTaste {
		return "taste", units.Quantity{}, 0
	}
	amount, grams := ch.Amount*factor, ch.Grams*factor
	u := units.Normalize(ch.Unit)
	if def, ok := units.LookupDefault(u); ok {
		if def.Kind == units.KindMass {
			g := amount * def.Grams
			return "mass", units.Quantity{Amount: g, Unit: "g"}, g
		}
		if ch.GramsSource == food.GramsSourcePortion || ch.GramsSource == food.GramsSourceManual {
			return "mass", units.Quantity{Amount: amount, Unit: u}, grams
		}
		grams = 0 // the estimate is for nutrition and recipe scaling only
	}
	_, base := units.ToBase(amount, u)
	return "unit:" + base, units.Quantity{Amount: amount, Unit: u}, grams
}

// acc accumulates one line's contributions and lists each session once.
type acc struct {
	leaf     *food.Food
	quantity units.Quantity
	grams    float64
	uses     []Use
	sessions map[int64]bool
}

func (a *acc) add(q units.Quantity, grams float64, bucket string) {
	a.grams += grams
	switch {
	case a.quantity.Unit == q.Unit:
		a.quantity.Amount += q.Amount
	case bucket == "mass":
		a.quantity = units.Quantity{Amount: a.grams, Unit: "g"}
	default:
		// Different metric volumes (e.g. 500 ml + 1 l) share the ml bucket.
		left, base := units.ToBase(a.quantity.Amount, a.quantity.Unit)
		right, _ := units.ToBase(q.Amount, q.Unit)
		a.quantity = units.Quantity{Amount: left + right, Unit: base}
	}
}

// List builds the list for [from, to]: every session cooking in the range,
// scaled by portions / reference_portions through its recipe tree, and every
// leaf component on a plate in the range, × eaters (spec §7.7), pinned or
// not: the plan simply is the plan (plan redesign D1). Sessions
// cooking before the range were bought for already, so their leftovers add
// nothing. The food trees load level by level (food.LoadTrees), never per
// session.
func (s *Service) List(ctx context.Context, from, to time.Time) (*List, error) {
	sessions, err := s.d.Source.SessionsCooking(ctx, from, to)
	if err != nil {
		return nil, err
	}
	leaves, err := s.d.Source.LeafUses(ctx, from, to)
	if err != nil {
		return nil, err
	}
	ids := make([]int64, 0, len(sessions)+len(leaves))
	for _, cs := range sessions {
		ids = append(ids, cs.FoodID)
	}
	for _, lu := range leaves {
		ids = append(ids, lu.FoodID)
	}
	nodes, err := food.LoadTrees(ctx, s.d.Foods, ids)
	if err != nil {
		return nil, err
	}

	accs := map[string]*acc{}
	add := func(ch food.FoodComponent, factor float64) *acc {
		bucket, q, weight := lineQuantity(ch, factor)
		id := linePrefix(ch.ChildID) + bucket
		a := accs[id]
		if a == nil {
			a = &acc{leaf: nodes[ch.ChildID], quantity: q, grams: weight, sessions: map[int64]bool{}}
			accs[id] = a
		} else {
			a.add(q, weight, bucket)
		}
		return a
	}

	for _, cs := range sessions {
		recipe := nodes[cs.FoodID]
		ref := 1.0
		if recipe.ReferencePortions != nil && *recipe.ReferencePortions > 0 {
			ref = *recipe.ReferencePortions
		}
		use := Use{SessionID: &cs.ID, FoodID: recipe.ID, FoodName: recipe.Name, Date: cs.CookDate, SlotID: cs.CookSlotID}
		err := expand(nodes, recipe, cs.Portions/ref, false, 0, func(ch food.FoodComponent, factor float64) {
			a := add(ch, factor)
			if !a.sessions[cs.ID] {
				a.sessions[cs.ID] = true
				a.uses = append(a.uses, use)
			}
		})
		if err != nil {
			return nil, err
		}
	}
	for _, lu := range leaves {
		leaf := nodes[lu.FoodID]
		a := add(food.FoodComponent{
			ChildID: lu.FoodID, Amount: lu.Amount, Unit: lu.Unit, Grams: lu.Grams, GramsSource: lu.GramsSource,
		}, lu.Eaters)
		a.uses = append(a.uses, Use{FoodID: leaf.ID, FoodName: leaf.Name, Date: lu.Date, SlotID: lu.SlotID})
	}

	slots, err := s.d.Slots.List(ctx, false)
	if err != nil {
		return nil, fmt.Errorf("list slots: %w", err)
	}
	order := make(plate.SlotOrder, len(slots))
	for _, sl := range slots {
		order[sl.ID] = sl.SortOrder
	}
	for id, a := range accs {
		if tapWater(a.leaf.Name) {
			delete(accs, id)
		}
	}
	foldToTaste(accs)
	return group(accs, order), nil
}

// foldToTaste merges a food's "to taste" line into its amount line: the
// amount already buys the food, so the to-taste recipes join its uses
// instead of a second line for the same food. With several amount lines
// (lines in different units stay apart) the first by line id takes them:
// the weight line, else the first unit line. A food only to taste keeps its
// to-taste line. Lines that are not merged keep their ids.
func foldToTaste(accs map[string]*acc) {
	target := map[int64]string{} // food -> its first amount line id
	for id, a := range accs {
		bucket := strings.TrimPrefix(id, linePrefix(a.leaf.ID))
		if bucket != "mass" && !strings.HasPrefix(bucket, "unit:") {
			continue
		}
		if t, ok := target[a.leaf.ID]; !ok || id < t {
			target[a.leaf.ID] = id
		}
	}
	for foodID, tid := range target {
		tasteID := linePrefix(foodID) + "taste"
		taste := accs[tasteID]
		if taste == nil {
			continue
		}
		a := accs[tid]
		for _, u := range taste.uses {
			if u.SessionID != nil {
				if a.sessions[*u.SessionID] {
					continue
				}
				a.sessions[*u.SessionID] = true
			}
			a.uses = append(a.uses, u)
		}
		delete(accs, tasteID)
	}
}

// expand walks composed food f at factor and emits each leaf line. A leaf
// child keeps its own unit, scaled by factor. A composed child contributes
// the share of its batch the parent uses: factor × link grams / the child's
// total child grams. Without a known share (the link has no quantity, or no
// line of the child has one) noQuantity lists everything below it as to-taste
// lines, so nothing to buy is left out.
func expand(nodes map[int64]*food.Food, f *food.Food, factor float64, noQuantity bool, depth int,
	emit func(ch food.FoodComponent, factor float64),
) error {
	if depth > maxDepth {
		return fmt.Errorf("%w: food tree deeper than %d", domain.ErrInvalidInput, maxDepth)
	}
	for _, ch := range f.Children {
		child := nodes[ch.ChildID]
		if child.Kind == food.KindLeaf {
			ch.ToTaste = ch.ToTaste || noQuantity
			emit(ch, factor)
			continue
		}
		total := 0.0
		for _, gc := range child.Children {
			if !gc.ToTaste {
				total += gc.Grams
			}
		}
		unknown := noQuantity || ch.ToTaste || total <= 0
		share := 0.0
		if !unknown {
			share = factor * ch.Grams / total
		}
		if err := expand(nodes, child, share, unknown, depth+1, emit); err != nil {
			return err
		}
	}
	return nil
}

// group turns the accumulators into sections in walk order, items sorted by
// name, uses in cell order (D12; sessions before leaf components in a cell).
func group(accs map[string]*acc, order plate.SlotOrder) *List {
	bySection := map[food.ShopSection][]Item{}
	for id, a := range accs {
		q := a.quantity
		it := Item{
			LineID: id, FoodID: a.leaf.ID, Name: a.leaf.Name, TotalGrams: a.grams,
			UsedIn: a.uses, Display: q, ToTaste: q.Unit == "",
		}
		sec := SectionOf(a.leaf)
		// Weights and metric volumes are rounded for display only after
		// aggregation (TotalGrams stays exact); other units keep their
		// amount, so a fractional spoon never rounds to zero.
		switch {
		case q.Unit == "g" && sec == food.SectionSpicesOils && volumeFood(sec, a.leaf.Name):
			// A sauce, oil, vinegar, syrup or broth a recipe gave by weight
			// is bought by volume: shown in ml at water density. This changes
			// only the display of the weight line, never what joins it.
			it.Display = units.Display(q.Amount, "ml")
		case q.Unit == "g" || q.Unit == "ml":
			it.Display = units.Display(q.Amount, q.Unit)
		}
		if buy, ok := units.Buy(q.Amount, q.Unit); ok {
			it.Buy = &buy
		}
		slices.SortStableFunc(it.UsedIn, func(a, b Use) int { return compareUses(a, b, order) })
		bySection[sec] = append(bySection[sec], it)
	}
	out := &List{Sections: []Section{}}
	for _, sec := range food.ShopSections {
		items := bySection[sec]
		if len(items) == 0 {
			continue
		}
		slices.SortFunc(items, func(a, b Item) int {
			if c := strings.Compare(strings.ToLower(a.Name), strings.ToLower(b.Name)); c != 0 {
				return c
			}
			if c := cmp.Compare(a.FoodID, b.FoodID); c != 0 {
				return c
			}
			return strings.Compare(a.LineID, b.LineID)
		})
		out.Sections = append(out.Sections, Section{Section: sec, Items: items})
		out.Count += len(items)
	}
	return out
}

// waterModifiers are the words that leave water plain: its temperature and
// salt ("boiling water", "Salzwasser", "kaltes Wasser").
var waterModifiers = []string{
	"kochend", "heiß", "kalt", "lauwarm", "kochendes", "heißes", "heisses", "warmes", "kaltes", "lauwarmes", "gesalzenes", "frisches",
	"boiling", "hot", "warm", "cold", "lukewarm", "salted", "salt", "tap", "ice", "plain", "fresh", "cooking",
	"leitungs", "salz", "eis", "koch", "nudel", "pasta",
}

// tapWater reports whether a food is water from the tap, plain or salted:
// it is not bought, so it stays off the shopping list (it still counts in
// the recipe and its nutrition). Mineral, sparkling or coconut water is
// bought; any word beside "water" and its modifiers keeps it listed.
func tapWater(name string) bool {
	words := strings.FieldsFunc(strings.ToLower(name), func(r rune) bool { return !unicode.IsLetter(r) })
	found := false
	for _, w := range words {
		switch {
		case w == "water" || w == "wasser":
			found = true
		case slices.Contains(waterModifiers, w):
		default:
			// A compound ("Leitungswasser", "Salzwasser"): a modifier, then water.
			rest, ok := strings.CutSuffix(w, "wasser")
			if !ok || !slices.Contains(waterModifiers, rest) {
				return false
			}
			found = true
		}
	}
	return found
}

func compareUses(a, b Use, order plate.SlotOrder) int {
	ca := plate.CellKey{Date: a.Date, SlotID: a.SlotID}
	if c := plate.Compare(ca, plate.CellKey{Date: b.Date, SlotID: b.SlotID}, order); c != 0 {
		return c
	}
	// Sessions first.
	if (a.SessionID == nil) != (b.SessionID == nil) {
		if a.SessionID != nil {
			return -1
		}
		return 1
	}
	return strings.Compare(a.FoodName, b.FoodName)
}

// liquidWords mark a food in a dry or spice section that is a liquid.
var liquidWords = []string{"öl", "oil", "essig", "vinegar", "sauce", "soße", "sirup", "syrup", "brühe", "broth", "stock", "wein", "wine"}

// solidWords mark the dry or pasty form of a liquid word (stock powder, a
// stock cube, a broth paste): bought by weight.
var solidWords = []string{"pulver", "powder", "würfel", "cube", "paste", "granulat", "granules", "konzentrat", "concentrate"}

// volumeFood reports whether a food is bought by volume. Spoons and cups of
// a recipe are converted to ml assuming water density (the food has no
// density of its own), which is only meaningful for liquids; flour, nuts,
// honey, nut butter and spices show in grams. Dry goods and bakery are solid;
// a spice-section food is solid unless its name says it is a liquid and not
// a powder, cube or paste of one.
func volumeFood(sec food.ShopSection, name string) bool {
	n := strings.ToLower(name)
	switch sec {
	case food.SectionDryGoods, food.SectionBakery:
		return false
	case food.SectionSpicesOils:
		for _, w := range solidWords {
			if strings.Contains(n, w) {
				return false
			}
		}
		for _, w := range liquidWords {
			if strings.HasPrefix(n, w) || strings.HasSuffix(n, w) || strings.Contains(n, " "+w) {
				return true
			}
		}
		return false
	}
	return true
}
