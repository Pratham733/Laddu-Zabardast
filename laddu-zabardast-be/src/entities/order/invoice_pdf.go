package order

import (
	"github.com/Pratham733/laddu-zabardast-be/src/config"
	"github.com/Pratham733/laddu-zabardast-be/src/invoicepdf"
	"os"
	"strings"
)

func configuredInvoiceValue(key string) string {
	// Keep configured details compact enough to fit into the printed blocks.
	value := []rune(strings.TrimSpace(os.Getenv(key)))
	return string(value[:min(len(value), 280)])
}

func invoiceCustomerName(ord Order) string { return strings.TrimSpace(ord.ShippingDetails.Name) }

func generatePDFBytes(ord Order, invoice issuedInvoice) []byte {
	support := config.StoreSupport()
	seller := invoicepdf.Seller{Name: configuredInvoiceValue("INVOICE_SELLER_NAME"), Address: configuredInvoiceValue("INVOICE_SELLER_ADDRESS"), BankDetails: configuredInvoiceValue("INVOICE_BANK_DETAILS"), Email: support.Email, Phones: support.Phones}
	ship := ord.ShippingDetails
	doc := invoicepdf.Document{ID: ord.ID, CreatedAt: ord.CreatedAt, Date: ord.Date, PaymentMethod: ord.PaymentMethod, PaymentStatus: ord.PaymentStatus, TotalAmount: ord.TotalAmount, Seller: seller,
		ShippingDetails: invoicepdf.Shipping{Name: ship.Name, Email: ship.Email, Phone: ship.Phone, Address: ship.Address, Street: ship.Street, City: ship.City, State: ship.State, PostalCode: ship.PostalCode, Zip: ship.Zip, Country: ship.Country}}
	for _, line := range ord.Items {
		item := invoicepdf.Item{Name: line.Name, Quantity: line.Quantity, Price: line.Price, SweetenerLabel: line.Sweetener.Label()}
		if line.Box != nil {
			item.Box = &invoicepdf.Box{}
			for _, part := range line.Box.Items {
				item.Box.Items = append(item.Box.Items, invoicepdf.Component{Name: part.Name, Quantity: part.Quantity})
			}
		}
		doc.Items = append(doc.Items, item)
	}
	return invoicepdf.Render(doc, invoicepdf.Metadata{Number: invoice.number(), IssuedAt: invoice.IssuedAt})
}
