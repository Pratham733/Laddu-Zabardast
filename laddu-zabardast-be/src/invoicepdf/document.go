// Package invoicepdf draws the same immutable invoice for the Go server and Cloudflare.
package invoicepdf

import (
	"github.com/Pratham733/laddu-zabardast-be/src/invoicetax"
	"time"
)

var invoiceZone = time.FixedZone("IST", 19800)

type Metadata struct {
	Number   string
	IssuedAt time.Time
}
type Shipping struct{ Name, Email, Phone, Address, Street, City, State, PostalCode, Zip, Country string }
type Component struct {
	Name     string
	Quantity int
}
type Box struct {
	Size  int
	Items []Component
}
type Item struct {
	Name, SweetenerLabel, Category string
	BoxSize                        int
	Quantity                       int
	Price                          float64
	Box                            *Box
	InvoiceTax                     *invoicetax.Classification
}
type Document struct {
	ID, CreatedAt, Date, PaymentMethod, PaymentStatus string
	ShippingDetails                                   Shipping
	Items                                             []Item
	TotalAmount                                       float64
	Subtotal                                          float64
	DeliveryFee                                       float64
	OrderDiscount                                     float64
	TaxExclusive                                      bool
}
