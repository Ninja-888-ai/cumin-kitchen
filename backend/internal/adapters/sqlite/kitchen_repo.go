package sqlite

import (
	"context"
	"database/sql"
	"fmt"

	"github.com/jaltszeimer/plantry/backend/internal/domain"
	"github.com/jaltszeimer/plantry/backend/internal/domain/kitchen"
)

// KitchenRepo implements kitchen.Repository backed by SQLite.
type KitchenRepo struct {
	conn
}

// NewKitchenRepo creates a SQLite-backed kitchen repository.
func NewKitchenRepo(db *sql.DB) *KitchenRepo {
	return &KitchenRepo{conn: newConn(db)}
}

var _ kitchen.Repository = (*KitchenRepo)(nil)

func (r *KitchenRepo) Basics(ctx context.Context) ([]kitchen.Food, error) {
	rows, err := r.queriesFor(ctx).ListBasicsAtHome(ctx)
	if err != nil {
		return nil, fmt.Errorf("list basics at home: %w", err)
	}
	out := make([]kitchen.Food, len(rows))
	for i, row := range rows {
		out[i] = kitchen.Food{ID: row.ID, Name: row.Name}
	}
	return out, nil
}

func (r *KitchenRepo) AddBasic(ctx context.Context, foodID int64) error {
	return r.setBasic(ctx, foodID, true)
}

func (r *KitchenRepo) RemoveBasic(ctx context.Context, foodID int64) error {
	return r.setBasic(ctx, foodID, false)
}

// Changing the whole food in Settings resets its line exceptions.
func (r *KitchenRepo) setBasic(ctx context.Context, foodID int64, home bool) error {
	return r.inTx(ctx, func(ctx context.Context) error {
		if _, err := r.dbtx(ctx).ExecContext(ctx, "DELETE FROM shopping_line_home WHERE food_id = ?", foodID); err != nil {
			return err
		}
		if home {
			return fkAsNotFound(r.queriesFor(ctx).AddBasicAtHome(ctx, foodID))
		}
		return r.queriesFor(ctx).RemoveBasicAtHome(ctx, foodID)
	})
}

func (r *KitchenRepo) LineHome(ctx context.Context) (map[string]bool, error) {
	rows, err := r.dbtx(ctx).QueryContext(ctx, "SELECT line_id, at_home FROM shopping_line_home")
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	out := map[string]bool{}
	for rows.Next() {
		var id string
		var home bool
		if err := rows.Scan(&id, &home); err != nil {
			return nil, err
		}
		out[id] = home
	}
	return out, rows.Err()
}

func (r *KitchenRepo) SetLineHome(ctx context.Context, foodID int64, lineID string, home bool) error {
	_, err := r.dbtx(ctx).ExecContext(ctx, `INSERT INTO shopping_line_home (line_id, food_id, at_home)
		VALUES (?, ?, ?) ON CONFLICT (line_id) DO UPDATE SET at_home = excluded.at_home`, lineID, foodID, home)
	return fkAsNotFound(err)
}

func (r *KitchenRepo) NeverItems(ctx context.Context) ([]kitchen.Food, error) {
	rows, err := r.queriesFor(ctx).ListNeverItems(ctx)
	if err != nil {
		return nil, fmt.Errorf("list never items: %w", err)
	}
	out := make([]kitchen.Food, len(rows))
	for i, row := range rows {
		out[i] = kitchen.Food{ID: row.ID, Name: row.Name}
	}
	return out, nil
}

func (r *KitchenRepo) AddNeverItem(ctx context.Context, foodID int64) error {
	return fkAsNotFound(r.queriesFor(ctx).AddNeverItem(ctx, foodID))
}

func (r *KitchenRepo) RemoveNeverItem(ctx context.Context, foodID int64) error {
	return r.queriesFor(ctx).RemoveNeverItem(ctx, foodID)
}

// fkAsNotFound maps a missing food to domain.ErrNotFound.
func fkAsNotFound(err error) error {
	if isForeignKeyViolation(err) {
		return domain.ErrNotFound
	}
	return err
}
