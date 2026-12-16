package order

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"strings"
	"time"

	utils "github.com/Pratham733/laddu-zabardast-be/src"
	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
)

func GenerateInvoiceHandler(w http.ResponseWriter, r *http.Request) {
	orderId := strings.TrimSpace(r.URL.Query().Get("orderId"))
	if err := validateInvoiceOrderId(orderId); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), utils.DefaultTimeout)
	defer cancel()

	filter, err := orderAccessFilter(r.WithContext(ctx))
	if err != nil {
		http.Error(w, "Authentication required", http.StatusUnauthorized)
		return
	}
	filter["_id"] = orderId
	var invoice issuedInvoice
	// Archived admin copies remain available if the order is removed from operations.
	if _, restricted := filter["userId"]; !restricted {
		err = invoiceCollection().FindOne(ctx, bson.M{"_id": orderId}).Decode(&invoice)
		if err != nil && !errors.Is(err, mongo.ErrNoDocuments) {
			http.Error(w, "Could not load the invoice", http.StatusServiceUnavailable)
			return
		}
	}
	if len(invoice.PDF) == 0 {
		var ord Order
		err = getCollection().FindOne(ctx, filter).Decode(&ord)
		if errors.Is(err, mongo.ErrNoDocuments) {
			http.Error(w, "Order not found", http.StatusNotFound)
			return
		}
		if err == nil {
			invoice, err = issueInvoice(ctx, ord, time.Now)
		}
		if err != nil {
			log.Printf("issue invoice: %v", err)
			http.Error(w, "Could not issue the invoice. Please try again.", http.StatusServiceUnavailable)
			return
		}
	}

	pdfData := invoice.PDF
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Set("Content-Type", "application/pdf")
	w.Header().Set("Access-Control-Expose-Headers", "Content-Disposition")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, invoiceFilename(invoice)))
	w.Header().Set("Content-Length", fmt.Sprintf("%d", len(pdfData)))
	w.WriteHeader(http.StatusOK)
	w.Write(pdfData)
}
