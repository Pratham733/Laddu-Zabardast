package order

import (
	"strings"

	"github.com/Pratham733/laddu-zabardast-be/src/invoicepdf"
)

func invoiceCustomerName(ord Order) string { return strings.TrimSpace(ord.ShippingDetails.Name) }

func generatePDFBytes(ord Order, invoice issuedInvoice) []byte {
	ship := ord.ShippingDetails
	doc := invoicepdf.Document{ID: ord.ID, CreatedAt: ord.CreatedAt, Date: ord.Date, PaymentMethod: ord.PaymentMethod, PaymentStatus: ord.PaymentStatus, TotalAmount: ord.TotalAmount,
		TaxExclusive:    ord.TaxExclusive,
		ShippingDetails: invoicepdf.Shipping{Name: ship.Name, Email: ship.Email, Phone: ship.Phone, Address: ship.Address, Street: ship.Street, City: ship.City, State: ship.State, PostalCode: ship.PostalCode, Zip: ship.Zip, Country: ship.Country}}
	for _, line := range ord.Items {
		item := invoicepdf.Item{Name: line.Name, Category: line.Category, BoxSize: line.BoxSize, Quantity: line.Quantity, Price: line.Price, SweetenerLabel: line.Sweetener.Label(), InvoiceTax: line.InvoiceTax}
		if line.Box != nil {
			item.Box = &invoicepdf.Box{Size: line.Box.Size}
			for _, part := range line.Box.Items {
				item.Box.Items = append(item.Box.Items, invoicepdf.Component{Name: part.Name, Quantity: part.Quantity})
			}
		}
		doc.Items = append(doc.Items, item)
	}
	return invoicepdf.Render(doc, invoicepdf.Metadata{Number: invoice.number(), IssuedAt: invoice.IssuedAt})
}
