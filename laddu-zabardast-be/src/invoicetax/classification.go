package invoicetax

import (
	"math"
	"os"
	"regexp"
	"strconv"
	"strings"
)

type Classification struct {
	HSN     string   `bson:"hsn" json:"hsn"`
	GSTRate *float64 `bson:"gstRate" json:"gstRate"`
}

var hsCode = regexp.MustCompile(`^(?:[0-9]{4}|[0-9]{6}|[0-9]{8})$`)

func (c *Classification) HSNCode() string {
	if c != nil && hsCode.MatchString(c.HSN) {
		return c.HSN
	}
	return ""
}

func (c *Classification) Valid() bool {
	if c.HSNCode() == "" || c.GSTRate == nil {
		return false
	}
	rate := *c.GSTRate
	return rate >= 0 && rate <= 100 && math.Abs(rate*100-math.Round(rate*100)) < 0.00001
}

// The shop supplied this classification for the named box in its invoice template.
func ForInvoiceItem(configured *Classification, name string) *Classification {
	if configured != nil {
		return configured
	}
	name = strings.Join(strings.Fields(strings.ToLower(name)), " ")
	name = strings.TrimSuffix(name, " (with carry bags)")
	if name == "assorted laddu box of 16" {
		rate := 5.0
		return &Classification{HSN: "17049020", GSTRate: &rate}
	}
	return nil
}

func CustomBox() *Classification {
	rate, err := strconv.ParseFloat(strings.TrimSpace(os.Getenv("CUSTOM_BOX_GST_RATE")), 64)
	if err != nil {
		return nil
	}
	tax := &Classification{HSN: strings.TrimSpace(os.Getenv("CUSTOM_BOX_HSN")), GSTRate: &rate}
	if !tax.Valid() {
		return nil
	}
	return tax
}
