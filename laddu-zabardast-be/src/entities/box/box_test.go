package box

import (
	"errors"
	"slices"
	"testing"

	"github.com/Pratham733/laddu-zabardast-be/src/entities/product"
)

func TestPrice(t *testing.T) {
	catalog := map[string]product.Product{
		"besan": {Name: "Besan Laddu", Price: 900, Weight: "Box of 9", Category: "laddu", Available: true,
			PackSizes: []product.PackSize{{ID: "large", Label: "Box of 16", Price: 1440}}},
		"coconut": {Name: "Coconut Laddu", Price: 750, Weight: "Box of 9", Category: "laddu", Available: true},
		"til":     {Name: "Til Laddu", Price: 600, Weight: "Box of 9", Category: "laddu", Available: true},
		"pista":   {Name: "Pista Laddu", Price: 900, Weight: "Box of 9", Category: "laddu", Available: true},
		"pickle":  {Name: "Mango Pickle", Price: 170, Weight: "Box of 9", Category: "pickle", Available: true},
		"soldout": {Name: "Sold Out Laddu", Price: 60, Weight: "Box of 9", Category: "laddu"},
		"weight":  {Name: "Laddu by Weight", Price: 250, Weight: "0.5kg", Category: "laddu", Available: true},
	}
	items := []Component{
		{ProductID: "coconut", Quantity: 3, Name: "Incorrect name"},
		{ProductID: "besan", Quantity: 3},
		{ProductID: "til", Quantity: 3},
	}
	first, err := Price(Selection{Size: 9, Items: items}, catalog)
	if err != nil {
		t.Fatal(err)
	}
	if first.Price != 750 || first.Selection.Items[1].Name != "Coconut Laddu" {
		t.Fatalf("unexpected box pricing or contents: %+v", first)
	}
	slices.Reverse(items)
	second, err := Price(Selection{Size: 9, Items: items}, catalog)
	if err != nil || first.ID != second.ID {
		t.Fatalf("changing selection order changed box identity: %+v, %v", second, err)
	}

	for _, item := range items {
		variety := catalog[item.ProductID]
		variety.SweetenerPrices = map[product.Sweetener]float64{product.Honey: variety.Price + 90}
		catalog[item.ProductID] = variety
	}
	honey, err := Price(Selection{Size: 9, Items: items, Sweetener: product.Honey}, catalog)
	if err != nil || honey.Price != 840 || honey.BasePrice != first.Price || honey.ID == first.ID {
		t.Fatalf("unexpected honey box: %+v, %v", honey, err)
	}
	if _, err := Price(Selection{Size: 9, Items: items, Sweetener: product.SugarFree}, catalog); !errors.Is(err, ErrSweetenerUnavailable) {
		t.Fatalf("expected unavailable sweetener, got %v", err)
	}

	large, err := Price(Selection{Size: 16, Items: []Component{{ProductID: "besan", Quantity: 4}, {ProductID: "coconut", Quantity: 4}, {ProductID: "til", Quantity: 4}, {ProductID: "pista", Quantity: 4}}}, catalog)
	if err != nil || large.Price != 1360 {
		t.Fatalf("expected matching size for Besan and the smallest listed box for Coconut: %+v, %v", large, err)
	}
	for _, id := range []string{"pickle", "soldout", "weight", "missing"} {
		t.Run(id, func(t *testing.T) {
			if _, err := Price(Selection{Size: 16, Items: []Component{{ProductID: id, Quantity: 4}, {ProductID: "besan", Quantity: 4}, {ProductID: "til", Quantity: 4}, {ProductID: "pista", Quantity: 4}}}, catalog); err == nil {
				t.Fatal("accepted unavailable or non-laddu product")
			}
		})
	}
}

func TestValidateItem(t *testing.T) {
	for _, tt := range []struct {
		name      string
		productID string
		box       *Selection
		wantError bool
	}{
		{name: "single product", productID: "besan"},
		{name: "complete box", box: &Selection{Size: 16, Items: []Component{{ProductID: "a", Quantity: 4}, {ProductID: "b", Quantity: 4}, {ProductID: "c", Quantity: 4}, {ProductID: "d", Quantity: 4}}}},
		{name: "underfilled", box: &Selection{Size: 9, Items: []Component{{ProductID: "besan", Quantity: 8}}}, wantError: true},
		{name: "overfilled", box: &Selection{Size: 9, Items: []Component{{ProductID: "besan", Quantity: 10}}}, wantError: true},
		{name: "bad size", box: &Selection{Size: 10, Items: []Component{{ProductID: "besan", Quantity: 10}}}, wantError: true},
		{name: "both line types", productID: "besan", box: &Selection{Size: 9}, wantError: true},
		{name: "duplicate", box: &Selection{Size: 9, Items: []Component{{ProductID: "besan", Quantity: 3}, {ProductID: " besan ", Quantity: 3}, {ProductID: "til", Quantity: 3}}}, wantError: true},
		{name: "four types in a nine box", box: &Selection{Size: 9, Items: []Component{{ProductID: "a", Quantity: 6}, {ProductID: "b", Quantity: 1}, {ProductID: "c", Quantity: 1}, {ProductID: "d", Quantity: 1}}}, wantError: true},
		{name: "five types in a sixteen box", box: &Selection{Size: 16, Items: []Component{{ProductID: "a", Quantity: 12}, {ProductID: "b", Quantity: 1}, {ProductID: "c", Quantity: 1}, {ProductID: "d", Quantity: 1}, {ProductID: "e", Quantity: 1}}}, wantError: true},
	} {
		t.Run(tt.name, func(t *testing.T) {
			if err := ValidateItem(tt.productID, tt.box); (err != nil) != tt.wantError {
				t.Fatalf("unexpected validation result: %v", err)
			}
		})
	}
}
