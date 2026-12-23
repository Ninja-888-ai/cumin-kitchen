package food

import "github.com/jaltszeimer/plantry/backend/internal/domain/units"

// KeepSavedWeights gives the lines of an edited recipe the weight they
// already have in saved, so a save never replaces a weight the user did not
// touch. A line matches a saved line of the same food and unit: with the same
// amount its weight stays, with another amount the weight scales with it. It
// reports which children it settled; the caller resolves the others.
//
// Not kept: a mass unit (always exact), a "no qty" line and a line sent with
// 0 grams (the way to ask for a new estimate).
func KeepSavedWeights(saved, children []FoodComponent) []bool {
	return keepWeights(saved, children, func(_, _ FoodComponent) bool { return false })
}

// userWeight reports whether the grams of ch, sent to replace old, are the
// user's own: marked as entered, or changed on a line whose unit has no
// portion, where the grams sent are the only source.
func userWeight(old, ch FoodComponent) bool {
	return enteredWeight(ch) || (old.GramsSource == GramsSourceManual && ch.Grams != old.Grams)
}

func keepWeights(saved, children []FoodComponent, entered func(old, ch FoodComponent) bool) []bool {
	kept := make([]bool, len(children))
	matched := make([]bool, len(children))
	used := make([]bool, len(saved))
	// Lines with an unchanged amount choose first: a recipe can list the same
	// food and unit twice.
	for _, sameAmount := range []bool{true, false} {
		for i := range children {
			ch := &children[i]
			if matched[i] || ch.ToTaste || ch.Grams <= 0 || units.IsMass(units.Normalize(ch.Unit)) {
				continue
			}
			for j, old := range saved {
				if used[j] || !sameLine(old, *ch) || (sameAmount && old.Amount != ch.Amount) {
					continue
				}
				used[j], matched[i] = true, true
				if entered(old, *ch) {
					break
				}
				if sameAmount {
					ch.Grams = old.Grams
				} else {
					ch.Grams = old.Grams / old.Amount * ch.Amount
				}
				ch.GramsSource = old.GramsSource
				kept[i] = true
				break
			}
		}
	}
	return kept
}

func sameLine(old, ch FoodComponent) bool {
	return old.ChildID == ch.ChildID && !old.ToTaste && old.Amount > 0 && old.Grams > 0 &&
		units.Normalize(old.Unit) == units.Normalize(ch.Unit)
}

// enteredWeight reports whether the user entered the line's weight. A mass
// unit never carries one: it converts exactly.
func enteredWeight(ch FoodComponent) bool {
	return ch.GramsSource == GramsSourceManual && ch.Grams > 0 && !ch.ToTaste && !units.IsMass(units.Normalize(ch.Unit))
}
