package sqlite

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"unicode"

	"github.com/jaltszeimer/plantry/backend/internal/adapters/sqlite/sqlcgen"
	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/template"
)

type TemplateRepo struct{ conn }

func NewTemplateRepo(db *sql.DB) *TemplateRepo {
	return &TemplateRepo{conn: newConn(db)}
}

// Use the smallest rune in each Unicode simple-fold cycle, giving the unique
// index the same equivalence as strings.EqualFold (including σ, ς and Σ).
func templateNameKey(name string) string {
	return strings.Map(func(r rune) rune {
		for {
			next := unicode.SimpleFold(r)
			if next <= r {
				return next
			}
			r = next
		}
	}, name)
}

func templateError(err error) error {
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return domain.ErrNotFound
	case isUniqueViolation(err, "week_templates.name"):
		return domain.ErrDuplicateName
	default:
		return err
	}
}

func (r *TemplateRepo) Create(ctx context.Context, name string, meals template.Meals) (int64, error) {
	data, err := json.Marshal(meals)
	if err != nil {
		return 0, err
	}
	id, err := r.queriesFor(ctx).CreateWeekTemplate(ctx, sqlcgen.CreateWeekTemplateParams{
		Name: name, NameKey: templateNameKey(name), MealsJson: string(data),
	})
	return id, templateError(err)
}

func (r *TemplateRepo) Get(ctx context.Context, id int64) (template.Meals, error) {
	var m template.Meals
	row, err := r.queriesFor(ctx).GetWeekTemplate(ctx, id)
	if err != nil {
		return m, templateError(err)
	}
	err = json.Unmarshal([]byte(row.MealsJson), &m)
	return m, err
}

func templateSummary(row sqlcgen.WeekTemplate) (template.Summary, error) {
	var m template.Meals
	if err := json.Unmarshal([]byte(row.MealsJson), &m); err != nil {
		return template.Summary{}, err
	}
	return template.Summary{ID: row.ID, Name: row.Name, MealCount: len(m.Plates)}, nil
}

func (r *TemplateRepo) List(ctx context.Context) ([]template.Summary, error) {
	rows, err := r.queriesFor(ctx).ListWeekTemplates(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]template.Summary, len(rows))
	for i, row := range rows {
		out[i], err = templateSummary(row)
		if err != nil {
			return nil, err
		}
	}
	return out, nil
}

func (r *TemplateRepo) Rename(ctx context.Context, id int64, name string) (template.Summary, error) {
	row, err := r.queriesFor(ctx).RenameWeekTemplate(ctx, sqlcgen.RenameWeekTemplateParams{
		ID: id, Name: name, NameKey: templateNameKey(name),
	})
	if err != nil {
		return template.Summary{}, templateError(err)
	}
	return templateSummary(row)
}

func (r *TemplateRepo) Delete(ctx context.Context, id int64) error {
	n, err := r.queriesFor(ctx).DeleteWeekTemplate(ctx, id)
	if err != nil {
		return err
	}
	if n == 0 {
		return domain.ErrNotFound
	}
	return nil
}
