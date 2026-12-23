package sqlite

import (
	"strings"

	sq "github.com/Masterminds/squirrel"
)

// foodSearch is the condition of a text search on foods, in two parts so the
// list can put name matches first.
type foodSearch struct {
	// byName: the food's own name, or a leaf's name in the other language or
	// its original database name.
	byName sq.Sqlizer
	// byIngredient: a recipe where each word is in its name or in the name of
	// one of its direct ingredients ("paneer spinach").
	byIngredient sq.Sqlizer
}

// newFoodSearch returns nil when the text has no words.
func newFoodSearch(text string) *foodSearch {
	words := strings.Fields(text)
	if len(words) == 0 {
		return nil
	}
	// LIKE catches substrings inside compound words, which FTS does not.
	inName, inOtherName, inRecipe := sq.And{}, sq.And{}, sq.And{}
	for _, w := range words {
		like := "%" + escapeLike(w) + "%"
		name := sq.Expr(`name LIKE ? ESCAPE '\'`, like)
		inName = append(inName, name)
		inOtherName = append(inOtherName, sq.Expr(foldName("n.name")+` LIKE `+foldName("?")+` ESCAPE '\'`, like))
		inRecipe = append(inRecipe, sq.Or{name, sq.Expr(`id IN (
			SELECT fc.parent_id FROM food_components fc JOIN foods c ON c.id = fc.child_id
			WHERE `+foldName("c.name")+` LIKE `+foldName("?")+` ESCAPE '\'
			UNION
			SELECT fc.parent_id FROM food_components fc JOIN food_names cn ON cn.food_id = fc.child_id
			WHERE `+foldName("cn.name")+` LIKE `+foldName("?")+` ESCAPE '\')`, like, like)})
	}
	fts := strings.Join(strings.Fields(sanitizeFTS5(text)), "* ") + "*"
	return &foodSearch{
		byName: sq.Or{
			sq.Expr("id IN (SELECT rowid FROM foods_fts WHERE foods_fts MATCH ?)", fts),
			inName,
			sq.Expr("id IN (SELECT n.food_id FROM food_names n WHERE ?)", inOtherName),
		},
		byIngredient: inRecipe,
	}
}
