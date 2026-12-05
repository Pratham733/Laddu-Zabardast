package invoicepdf

import (
	"bytes"
	"compress/zlib"
	"io"
	"regexp"
	"testing"
	"time"

	"github.com/Pratham733/laddu-zabardast-be/src/invoicetax"
)

func TestInvoiceTaxMatchesExample(t *testing.T) {
	order := Document{
		ShippingDetails: Shipping{State: "Maharashtra"},
		Items:           []Item{{Name: "ASSORTED LADDU BOX OF 16 (With Carry Bags)", Quantity: 56, Price: 900}},
		TotalAmount:     52920,
		TaxExclusive:    true,
	}
	tax := calculateTax(order)
	if tax.net != 5040000 || tax.igst != 252000 || tax.cgst != 0 || tax.sgst != 0 || tax.roundOff != 0 || tax.lines[0].unitNet != 90000 || tax.lines[0].hsn != "21069099" {
		t.Fatalf("incorrect interstate breakdown: %+v", tax)
	}
	pdf := Render(order, Metadata{Number: "20261204000001", IssuedAt: time.Date(2026, 12, 4, 0, 0, 0, 0, time.UTC)})
	var contents bytes.Buffer
	for _, bounds := range regexp.MustCompile(`/Length [0-9]+ >>\nstream\n`).FindAllIndex(pdf, -1) {
		stream, err := zlib.NewReader(bytes.NewReader(pdf[bounds[1]:]))
		if err == nil {
			_, _ = io.Copy(&contents, stream)
			_ = stream.Close()
		}
	}
	for _, expected := range []string{"21069099", "27 - Maharashtra", "50,400.00", "2,520.00", "52,920.00",
		`Integrated GST - IGST \(@5%\)`, `Central GST - CGST \(@2.5%\)`, `State GST - SGST \(@2.5%\)`} {
		if !bytes.Contains(contents.Bytes(), []byte(expected)) {
			t.Errorf("invoice PDF is missing %q", expected)
		}
	}
	order.ShippingDetails.State = "UP"
	tax = calculateTax(order)
	if tax.net != 5040000 || tax.cgst != 126000 || tax.sgst != 126000 || tax.igst != 0 {
		t.Fatalf("incorrect within-state breakdown: %+v", tax)
	}
	order.TaxExclusive = false
	order.Items[0].Price = 945
	tax = calculateTax(order)
	if tax.net != 5040000 || tax.roundOff != 0 || tax.cgst != 126000 || tax.sgst != 126000 {
		t.Fatalf("legacy GST-inclusive prices must reconcile to the recorded total: %+v", tax)
	}
	order.ShippingDetails.State = ""
	tax = calculateTax(order)
	if tax.known || !tax.ratesComplete || tax.rate != 5 || tax.lines[0].hsn != "21069099" {
		t.Fatalf("the saved rates and code should display while tax allocation is pending: %+v", tax)
	}
	zero := 0.0
	order.Items[0].InvoiceTax = &invoicetax.Classification{HSN: "2106", GSTRate: &zero}
	tax = calculateTax(order)
	if tax.rate != 0 || tax.lines[0].hsn != "2106" {
		t.Fatalf("a configured classification must take precedence: %+v", tax)
	}
}

func TestInvoiceTaxApportionsDeliveryAndDiscount(t *testing.T) {
	five, eighteen := 5.0, 18.0
	order := Document{
		ShippingDetails: Shipping{State: "Delhi"},
		Items: []Item{
			{Quantity: 1, Price: 105, InvoiceTax: &invoicetax.Classification{HSN: "17049020", GSTRate: &five}},
			{Quantity: 1, Price: 118, InvoiceTax: &invoicetax.Classification{HSN: "2001", GSTRate: &eighteen}},
		},
		DeliveryFee: 22.30, OrderDiscount: 11.15, TotalAmount: 234.15,
	}
	tax := calculateTax(order)
	if tax.uniform || tax.roundOff != 0 || tax.net != 21000 || tax.igst != 2415 || tax.lines[0].gross != 11025 || tax.lines[1].gross != 12390 {
		t.Fatalf("incorrect mixed-rate breakdown: %+v", tax)
	}
	order.Items[1].InvoiceTax = nil
	tax = calculateTax(order)
	if !tax.known || !tax.missing || tax.unclassified != 12390 || tax.lines[1].classified {
		t.Fatalf("unclassified item should retain its gross amount: %+v", tax)
	}
	order.ShippingDetails.State = ""
	tax = calculateTax(order)
	if tax.known || !tax.missing || tax.unclassified != 23415 {
		t.Fatalf("unknown state should leave GST pending: %+v", tax)
	}
}
