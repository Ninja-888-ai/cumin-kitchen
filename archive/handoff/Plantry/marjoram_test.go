package shopping_test

import (
	"context"
	"github.com/jaltszeimer/plantry/backend/internal/domain/plate"
	"testing"
)

func TestMarjoram(t *testing.T) {
	f := ac1Foods()
	f.foods[beansID].Name = "Dry rice"
	f.foods[chiliID].Name = "Curry"
	f.foods[sauceID].Name = "Rice bowl"
	for id, g := range map[int64]float64{chiliID: 300, sauceID: 150} {
		c := f.children[id][0]
		c.ChildID = beansID
		c.Amount = g
		c.Grams = g
		f.children[id] = f.children[id][:1]
		f.children[id][0] = c
	}
	b := chiliSession(8, 2)
	b.FoodID = sauceID
	b.CookDate = day("2026-11-02")
	for guests, want := range map[int]float64{2: 525, 1: 450} {
		src := &fakeSource{sessions: []plate.CookSession{chiliSession(7, float64(3+guests)), b}}
		l, e := newSvc(src, f).List(context.Background(), day("2026-10-31"), day("2026-11-06"))
		if e != nil {
			t.Fatal(e)
		}
		_, r := findItem(t, l, beansID)
		t.Log(guests, r.Display, len(r.UsedIn))
		if l.Count != 1 || r.TotalGrams != want || len(r.UsedIn) != 2 {
			t.Fail()
		}
	}
}
