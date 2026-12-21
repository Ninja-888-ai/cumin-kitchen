package planning

import "strings"

// SavedPlanNotesForTest is the saved note lines of a proposal (the plan the
// chooser made is both the original and the final one).
func SavedPlanNotesForTest(in ChooseInput, p Proposal) string {
	return strings.Join(savedPlanNotes(in, p, p), "\n")
}
