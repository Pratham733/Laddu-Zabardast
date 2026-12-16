package product

import (
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"
)

type PackSize struct {
	ID    string  `bson:"id" json:"id"`
	Label string  `bson:"label" json:"label"`
	Price float64 `bson:"price" json:"price"`
}

var packIDPattern = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)
var boxLabelPattern = regexp.MustCompile(`(?i)^box of\s+(\d+)$`)

func BoxPieceCount(label string) int {
	match := boxLabelPattern.FindStringSubmatch(strings.TrimSpace(label))
	if match == nil {
		return 0
	}
	count, err := strconv.Atoi(match[1])
	if err != nil || count > 1<<53-1 {
		return 0
	}
	return count
}

// BoxPack returns the matching box size, or the smallest listed box.
func (p Product) BoxPack(preferredCount int) (count int, price float64) {
	if p.Category != string(TypeLaddu) {
		return 0, 0
	}
	if pieces := BoxPieceCount(p.Weight); pieces > 0 && validPrice(p.Price) {
		count, price = pieces, p.Price
	}
	if count == preferredCount && count > 0 {
		return count, price
	}
	for _, size := range p.PackSizes {
		pieces := BoxPieceCount(size.Label)
		if pieces == 0 || !validPrice(size.Price) {
			continue
		}
		if pieces == preferredCount {
			return pieces, size.Price
		}
		if count == 0 || pieces < count {
			count, price = pieces, size.Price
		}
	}
	return count, price
}

func validateLadduMeasurement(category, label string, sizes []PackSize) error {
	if category != string(TypeLaddu) {
		return nil
	}
	primary := BoxPieceCount(label)
	if primary == 0 {
		return fmt.Errorf("enter a laddu count for each box size")
	}
	counts := map[int]bool{primary: true}
	for _, size := range sizes {
		count := BoxPieceCount(size.Label)
		if count == 0 {
			return fmt.Errorf("enter a laddu count for each box size")
		}
		if counts[count] {
			return fmt.Errorf("each box size needs a different laddu count")
		}
		counts[count] = true
	}
	return nil
}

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
		p.Weight = size.Label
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
