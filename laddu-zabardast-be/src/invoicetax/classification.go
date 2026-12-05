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

var ladduName = regexp.MustCompile(`(?i)\b(laddus?|laddoos?)\b`)

func ForInvoiceItem(configured *Classification, category, name string) *Classification {
	if configured.Valid() {
		return configured
	}
	if category == "laddu" || category == "" && ladduName.MatchString(name) {
		rate := 5.0
		return &Classification{HSN: "21069099", GSTRate: &rate}
	}
	return nil
}

func CustomBox() *Classification {
	rate, err := strconv.ParseFloat(strings.TrimSpace(os.Getenv("CUSTOM_BOX_GST_RATE")), 64)
	if err != nil {
		return ForInvoiceItem(nil, "laddu", "")
	}
	tax := &Classification{HSN: strings.TrimSpace(os.Getenv("CUSTOM_BOX_HSN")), GSTRate: &rate}
	if !tax.Valid() {
		return ForInvoiceItem(nil, "laddu", "")
	}
	return tax
}
