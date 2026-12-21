package planning

import (
	"cmp"
	"slices"
	"time"

	"github.com/jaltszeimer/plantry/backend/internal/domain/availability"
	"github.com/jaltszeimer/plantry/backend/internal/domain/diet"
	"github.com/jaltszeimer/plantry/backend/internal/domain/plate"
	"github.com/jaltszeimer/plantry/backend/internal/domain/slot"
)

// Back-to-back (Cumin Kitchen): the same dish is never the main of two meals
// in a row, a lunch then the dinner of that day or a dinner then the next
// day's lunch. Leftovers stay: a dinner may come back as a later dinner or the
// lunch after next. Only lunches and dinners count (breakfast is a light
// slot); a variant group is one dish (State.dish).
//
// The heuristic keeps it when it picks: a batch does not cover the meal after
// one it feeds (cover), a cell does not eat a batch whose dish is a
// neighbour's main (pickSupply, growable), and a cook ranks such a dish last
// (pickMain). Only the last resort before an empty meal (eatAnyway) may break
// it, and the run note then names the day.

// fullSlots are the lunch and dinner slots in slot order: the slots that are
// not light and that the plan cooks for (a slot whose cells are all routine
// or No plate, such as a breakfast eaten outside the plan, is no meal here).
func (s State) fullSlots() []int64 {
	planned, known := map[int64]bool{}, map[int64]bool{}
	for _, c := range s.Cells {
		known[c.SlotID] = true
		if c.Mode == availability.ModePlan {
			planned[c.SlotID] = true
		}
	}
	seen := map[int64]bool{}
	var out []int64
	add := func(id int64) {
		if !seen[id] && !isLightSlot(s, id) && (planned[id] || !known[id]) {
			seen[id] = true
			out = append(out, id)
		}
	}
	for _, c := range s.Cells {
		add(c.SlotID)
	}
	for id := range s.SlotBand {
		add(id)
	}
	slices.SortFunc(out, func(a, b int64) int {
		return cmp.Or(cmp.Compare(s.SlotOrder[a], s.SlotOrder[b]), cmp.Compare(a, b))
	})
	return out
}

func isLightSlot(s State, id int64) bool {
	k, ok := s.SlotKind[id]
	return ok && k == slot.KindLight
}

// mealNeighbours are the meal before c and the meal after it among the
// lunch and dinner slots, across midnight. A light cell has none.
func mealNeighbours(slots []int64, c plate.CellKey) []plate.CellKey {
	i := slices.Index(slots, c.SlotID)
	if i < 0 {
		return nil
	}
	n := len(slots)
	prev := plate.CellKey{Date: c.Date, SlotID: slots[(i+n-1)%n]}
	if i == 0 {
		prev.Date = c.Date.AddDate(0, 0, -1)
	}
	next := plate.CellKey{Date: c.Date, SlotID: slots[(i+1)%n]}
	if i == n-1 {
		next.Date = c.Date.AddDate(0, 0, 1)
	}
	return []plate.CellKey{prev, next}
}

// adjacentCells reports whether a and b are meals in a row.
func adjacentCells(slots []int64, a, b plate.CellKey) bool {
	for _, n := range mealNeighbours(slots, a) {
		if n.Equal(b) {
			return true
		}
	}
	return false
}

// BackToBack is one meal whose main is the dish of the meal before it.
type BackToBack struct {
	Date   time.Time
	SlotID int64
	FoodID int64
	// PrevFoodID is the main of the meal before: FoodID or a variant of it.
	PrevFoodID int64
}

// BackToBacks lists the meals of t whose main repeats the dish of the meal
// right before them (the state after Merge, or as persisted), in cell order.
func BackToBacks(s State, t Target) []BackToBack {
	slots := s.fullSlots()
	if len(slots) == 0 {
		return nil
	}
	routine := map[cellID]bool{}
	for _, c := range s.Cells {
		routine[idOf(c.Key())] = c.Mode == availability.ModeRoutine
	}
	mains := map[cellID]int64{}
	for _, p := range s.Plates {
		if id := s.mainOf(p); id != 0 && !routine[idOf(p.Cell())] {
			mains[idOf(p.Cell())] = id
		}
	}
	var out []BackToBack
	for _, c := range t.Cells {
		id, ok := mains[idOf(c)]
		if !ok {
			continue
		}
		prev := mealNeighbours(slots, c)
		if len(prev) == 0 {
			continue
		}
		if p, ok := mains[idOf(prev[0])]; ok && s.dish(p) == s.dish(id) {
			out = append(out, BackToBack{Date: c.Date, SlotID: c.SlotID, FoodID: id, PrevFoodID: p})
		}
	}
	slices.SortFunc(out, func(a, b BackToBack) int {
		return plate.Compare(plate.CellKey{Date: a.Date, SlotID: a.SlotID}, plate.CellKey{Date: b.Date, SlotID: b.SlotID}, s.SlotOrder)
	})
	return out
}

// initMains records the main dish of every plate the state holds, so the
// planner can see the meals around a cell (backToBack).
func (h *planner) initMains() {
	h.slots = h.s.fullSlots()
	h.mains = map[cellID]int64{}
	for _, p := range h.s.Plates {
		if id := h.s.mainOf(p); id != 0 && !h.x.routine(p.Cell()) {
			h.mains[idOf(p.Cell())] = h.s.dish(id)
		}
	}
}

// noteMain records the main dish of a placed proposed plate.
func (h *planner) noteMain(pp ProposedPlate) {
	c := plate.CellKey{Date: pp.Date, SlotID: pp.SlotID}
	if id := h.s.proposedMain(pp); id != 0 && !h.x.routine(c) {
		h.mains[idOf(c)] = h.s.dish(id)
	}
}

// backToBack reports whether food as the main of c would repeat the main of
// the meal before or after c.
func (h *planner) backToBack(foodID int64, c plate.CellKey) bool {
	dish := h.s.dish(foodID)
	for _, n := range mealNeighbours(h.slots, c) {
		if d, ok := h.mains[idOf(n)]; ok && d == dish {
			return true
		}
	}
	return false
}

// followsCovered reports whether o is the meal right before or after a cell
// the batch being sized already feeds.
func (h *planner) followsCovered(out []covered, o plate.CellKey) bool {
	for _, cc := range out {
		if adjacentCells(h.slots, cc.cell, o) {
			return true
		}
	}
	return false
}

// uncoverNext takes the meal after c back out of the proposal when it eats
// a leftover of the dish c now holds (a last-resort repeat, or a batch c took
// from that meal), so the dish is not served twice in a row. The meal is
// open again and the walk fills it later (it comes after c).
func (h *planner) uncoverNext(c plate.CellKey) {
	ns := mealNeighbours(h.slots, c)
	if len(ns) < 2 {
		return
	}
	next := ns[1]
	dish, ok := h.mains[idOf(c)]
	if !ok || h.mains[idOf(next)] != dish {
		return
	}
	h.uncover(next)
}

// uncoverOverCap keeps S8 when a relaxed fill of eatAnyway made the dish of
// c the main of more meals than allowed: it takes back the latest leftover
// plate of that dish after c (the walk fills that meal again).
func (h *planner) uncoverOverCap(c plate.CellKey) {
	i := slices.IndexFunc(h.prop.Plates, func(pp ProposedPlate) bool {
		return pp.PlateID == 0 && (plate.CellKey{Date: pp.Date, SlotID: pp.SlotID}).Equal(c)
	})
	if i < 0 || h.x.mealOf(c.SlotID) != mealFull {
		return
	}
	dish := h.s.mealDish(h.s.proposedMain(h.prop.Plates[i]))
	for dish != 0 && h.dishMeals(dish) > h.s.Settings.MaxDishMeals() {
		var last *plate.CellKey
		for _, pp := range h.prop.Plates {
			n := plate.CellKey{Date: pp.Date, SlotID: pp.SlotID}
			if pp.PlateID != 0 || !plate.Before(c, n, h.order) || h.x.mealOf(n.SlotID) != mealFull || h.s.mealDish(h.s.proposedMain(pp)) != dish {
				continue
			}
			if _, _, ok := h.uncoverable(n); ok && (last == nil || plate.Before(*last, n, h.order)) {
				last = &n
			}
		}
		if last == nil || !h.uncover(*last) {
			return
		}
	}
}

// uncover takes the leftover plate on n back out of the proposal (see
// uncoverable): its portions return to their batches and n is open again.
func (h *planner) uncover(next plate.CellKey) bool {
	i, sessions, ok := h.uncoverable(next)
	if !ok {
		return false
	}
	pp := h.prop.Plates[i]
	eaters := pp.eaters(h.s)
	for k, pc := range pp.Components {
		ps := &h.prop.Sessions[sessions[k]]
		take := eaters * pc.Portions
		if ps.FrozenPortions > epsilon && next.Date.After(ps.CookDate.AddDate(0, 0, h.s.Settings.KeepDays(h.s.Foods[ps.FoodID].KeepDays))) {
			ps.FrozenPortions = max(0, ps.FrozenPortions-take)
		}
		ps.Portions = max(0, ps.Portions-take)
	}
	h.prop.Plates = slices.Delete(h.prop.Plates, i, i+1)
	h.recountMeatDay(next.Date)
	delete(h.mains, idOf(next))
	h.done[idOf(next)] = false
	if m := h.s.proposedMain(pp); m != 0 {
		if j := slices.Index(h.exposed, exposure{pp.Date, m}); j >= 0 {
			h.exposed = slices.Delete(h.exposed, j, j+1)
		}
	}
	h.choices = append(h.choices, heuristicChoice{Date: next.Date.Format(time.DateOnly), SlotID: next.SlotID, Reason: "uncovered_back_to_back"})
	return true
}

// recountMeatDay sets whether date is still a meat day (H5) after a plate
// left it: a fixed or proposed plate of the day with an omnivore food.
func (h *planner) recountMeatDay(date time.Time) {
	d := dayOf(date)
	delete(h.meatDays, d)
	if !h.s.Window.Contains(date) {
		return
	}
	meat := func(id int64) bool { return h.s.Foods[id].DietClass == diet.Omnivore }
	for _, p := range h.s.Plates {
		if dayOf(p.Date) == d && slices.ContainsFunc(p.Components, func(c Component) bool { return meat(c.FoodID) }) {
			h.meatDays[d] = true
			return
		}
	}
	for _, pp := range h.prop.Plates {
		if dayOf(pp.Date) == d && slices.ContainsFunc(pp.Components, func(c ProposedComponent) bool { return meat(c.FoodID) }) {
			h.meatDays[d] = true
			return
		}
	}
}

// uncoverable finds the proposed plate on cell n that only eats leftovers of
// proposed batches (not their cook cell): its index and the sessions of its
// components. Such a plate can be taken back and the cell filled again.
func (h *planner) uncoverable(n plate.CellKey) (int, []int, bool) {
	if !h.x.inTarget(n) {
		return 0, nil, false
	}
	for i, pp := range h.prop.Plates {
		if pp.PlateID != 0 || !(plate.CellKey{Date: pp.Date, SlotID: pp.SlotID}).Equal(n) {
			continue
		}
		var sessions []int
		for _, pc := range pp.Components {
			j := h.sessionIndex(pc.SessionKey)
			if j < 0 {
				return 0, nil, false
			}
			ps := h.prop.Sessions[j]
			if n.Equal(plate.CellKey{Date: ps.CookDate, SlotID: ps.CookSlotID}) {
				return 0, nil, false
			}
			sessions = append(sessions, j)
		}
		return i, sessions, true
	}
	return 0, nil, false
}

// repeatBlocks reports whether food as the main of c breaks the back-to-back
// rule as the walk stands: never with allowRepeat, and with allowUncover not
// when the only clash is a leftover on the meal after c that uncoverNext can
// take back.
func (h *planner) repeatBlocks(foodID int64, c plate.CellKey) bool {
	if h.allowRepeat {
		return false
	}
	if !h.allowUncover {
		return h.backToBack(foodID, c)
	}
	ns := mealNeighbours(h.slots, c)
	if len(ns) < 2 {
		return false
	}
	dish := h.s.dish(foodID)
	if d, ok := h.mains[idOf(ns[0])]; ok && d == dish {
		return true
	}
	if d, ok := h.mains[idOf(ns[1])]; ok && d == dish {
		_, _, ok := h.uncoverable(ns[1])
		return !ok
	}
	return false
}

// sessionIndex is the index of the proposed session with key k, or -1.
func (h *planner) sessionIndex(k string) int {
	if k == "" {
		return -1
	}
	return slices.IndexFunc(h.prop.Sessions, func(ps ProposedSession) bool { return ps.Key == k })
}
