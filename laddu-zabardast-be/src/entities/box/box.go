package box

import (
	"crypto/sha256"
	"errors"
	"fmt"
	"math"
	"sort"
	"strings"

	"github.com/Pratham733/laddu-zabardast-be/src/entities/product"
)

type Component struct {
	ProductID string `bson:"productId" json:"productId"`
	Quantity  int    `bson:"quantity" json:"quantity"`
	Name      string `bson:"name,omitempty" json:"name,omitempty"`
}

type Selection struct {
	Size      int               `bson:"size" json:"size"`
	Items     []Component       `bson:"items" json:"items"`
	Sweetener product.Sweetener `bson:"sweetener,omitempty" json:"sweetener,omitempty"`
}

var ErrSweetenerUnavailable = errors.New("the selected sweetener is unavailable for one or more laddus in this box")

func (s Selection) Name() string {
	return fmt.Sprintf("Custom Laddu Box (%d)", s.Size)
}

// ValidateItem checks the two supported cart and order line shapes.
func ValidateItem(productID string, selection *Selection) error {
	productID = strings.TrimSpace(productID)
	if selection == nil {
		if productID == "" {
			return errors.New("productId is required")
		}
		return nil
	}
	if productID != "" {
		return errors.New("a box line cannot also specify a productId")
	}
	if selection.Sweetener != "" && selection.Sweetener.Label() == "" {
		return errors.New("invalid box sweetener")
	}
	var varieties int
	switch selection.Size {
	case 9:
		varieties = 3
	case 16:
		varieties = 4
	default:
		return errors.New("box size must be 9 or 16")
	}
	if len(selection.Items) != varieties {
		return fmt.Errorf("choose exactly %d different varieties for a box of %d", varieties, selection.Size)
	}
	pieces := selection.Size / varieties
	seen := make(map[string]bool, len(selection.Items))
	for _, component := range selection.Items {
		id := strings.TrimSpace(component.ProductID)
		if id == "" || component.Quantity != pieces {
			return fmt.Errorf("choose %d laddus of each variety", pieces)
		}
		if seen[id] {
			return errors.New("choose different laddu varieties")
		}
		seen[id] = true
	}
	return nil
}

func (s Selection) AppendProductIDs(ids []string) []string {
	for _, item := range s.Items {
		ids = append(ids, strings.TrimSpace(item.ProductID))
	}
	return ids
}

type PricedSelection struct {
	ID              string
	Selection       Selection
	Price           float64
	BasePrice       float64
	SweetenerPrices map[product.Sweetener]float64
}

func Price(selection Selection, catalog map[string]product.Product) (PricedSelection, error) {
	if err := ValidateItem("", &selection); err != nil {
		return PricedSelection{}, err
	}
	items := make([]Component, 0, len(selection.Items))
	var cents float64
	options := map[product.Sweetener]float64{
		product.Standard: 0, product.Jaggery: 0, product.Honey: 0, product.SugarFree: 0,
	}
	for _, component := range selection.Items {
		id := strings.TrimSpace(component.ProductID)
		p, ok := catalog[id]
		count, price := p.BoxPack(selection.Size)
		if !ok || !p.Available || count == 0 {
			return PricedSelection{}, fmt.Errorf("laddu %s is unavailable for custom boxes", id)
		}
		quantity := float64(component.Quantity)
		packCents := math.Round(price * 100)
		cents += math.Round(packCents * quantity / float64(count))
		variants := p.Options()
		base := variants[product.Standard]
		if base == 0 {
			base = variants[product.Jaggery]
		}
		for choice := range options {
			variant, available := variants[choice]
			adjusted := packCents + math.Round(variant*100) - math.Round(base*100)
			if !available || adjusted <= 0 {
				delete(options, choice)
			} else {
				options[choice] += math.Round(adjusted * quantity / float64(count))
			}
		}
		items = append(items, Component{ProductID: id, Quantity: component.Quantity, Name: p.Name})
	}
	sort.Slice(items, func(i, j int) bool { return items[i].ProductID < items[j].ProductID })
	key := sha256.New()
	fmt.Fprintf(key, "%d;", selection.Size)
	for _, item := range items {
		fmt.Fprintf(key, "%d:%s:%d;", len(item.ProductID), item.ProductID, item.Quantity)
	}
	if selection.Sweetener != "" {
		fmt.Fprint(key, "sweetener:", selection.Sweetener)
	}
	priced := PricedSelection{
		ID:              fmt.Sprintf("box-%x", key.Sum(nil)),
		Selection:       Selection{Size: selection.Size, Items: items, Sweetener: selection.Sweetener},
		Price:           cents / 100,
		BasePrice:       cents / 100,
		SweetenerPrices: options,
	}
	for choice := range options {
		options[choice] /= 100
	}
	if selection.Sweetener != "" {
		price, ok := options[selection.Sweetener]
		if !ok {
			return priced, ErrSweetenerUnavailable
		}
		priced.Price = price
	}
	return priced, nil
}
