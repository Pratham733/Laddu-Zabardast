package product

import (
	"fmt"
	"math"
	"regexp"
	"strings"
)

type PackSize struct {
	ID    string  `bson:"id" json:"id"`
	Label string  `bson:"label" json:"label"`
	Price float64 `bson:"price" json:"price"`
}

var packIDPattern = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)

func validatePackSizes(sizes []PackSize) error {
	if len(sizes) > 20 {
		return fmt.Errorf("add up to 20 sizes")
	}
	ids, labels := map[string]bool{}, map[string]bool{}
	for _, size := range sizes {
		label := strings.ToLower(strings.Join(strings.Fields(size.Label), ""))
		if !packIDPattern.MatchString(size.ID) || ids[size.ID] || label == "" || len([]rune(size.Label)) > 36 || labels[label] || !validPrice(size.Price) {
			return fmt.Errorf("each size needs a unique ID, label and a positive price")
		}
		ids[size.ID] = true
		labels[label] = true
	}
	return nil
}

func (p Product) WithPackSize(id string) (Product, error) {
	if id == "" {
		return p, nil
	}
	for _, size := range p.PackSizes {
		if size.ID != id {
			continue
		}
		prices := p.Options()
		if len(prices) > 0 {
			base := prices[Standard]
			if base == 0 {
				base = prices[Jaggery]
			}
			offset := math.Round(size.Price*100) - math.Round(base*100)
			for choice, amount := range prices {
				prices[choice] = (math.Round(amount*100) + offset) / 100
			}
		}
		p.SweetenerPrices = prices
		p.Price = size.Price
		p.Name += " (" + size.Label + ")"
		return p, nil
	}
	return Product{}, fmt.Errorf("selected size unavailable")
}

func PackLineID(productID, packID string, choice Sweetener) string {
	if packID != "" {
		productID += ":pack:" + packID
	}
	return LineID(productID, choice)
}
