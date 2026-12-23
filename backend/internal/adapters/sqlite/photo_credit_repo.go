package sqlite

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/jaltszeimer/plantry/backend/internal/adapters/sqlite/sqlcgen"
	"github.com/jaltszeimer/plantry/backend/internal/domain/photo"
)

// PhotoCreditRepo stores the credits of recipe photos. FoodRepo.SetImage
// deletes a credit, since it belongs to one picture.
type PhotoCreditRepo struct{ conn }

// NewPhotoCreditRepo constructs a PhotoCreditRepo.
func NewPhotoCreditRepo(db *sql.DB) *PhotoCreditRepo { return &PhotoCreditRepo{newConn(db)} }

// Get returns the credit of the food's photo, nil without one.
func (r *PhotoCreditRepo) Get(ctx context.Context, foodID int64) (*photo.Credit, error) {
	row, err := r.queriesFor(ctx).GetFoodPhotoCredit(ctx, foodID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get photo credit: %w", err)
	}
	return &photo.Credit{
		Source: row.Source, SourcePage: row.SourcePage, Title: row.Title,
		Author: row.Author, License: row.License, LicenseURL: row.LicenseUrl,
	}, nil
}

// Insert stores the credit of the photo the food has now.
func (r *PhotoCreditRepo) Insert(ctx context.Context, foodID int64, c photo.Credit) error {
	if err := r.queriesFor(ctx).InsertFoodPhotoCredit(ctx, sqlcgen.InsertFoodPhotoCreditParams{
		FoodID: foodID, Source: c.Source, SourcePage: c.SourcePage, Title: c.Title,
		Author: c.Author, License: c.License, LicenseUrl: c.LicenseURL,
	}); err != nil {
		return fmt.Errorf("insert photo credit: %w", err)
	}
	return nil
}
