package order

import (
	"errors"
	"math"
	"net/http"
	"strings"

	"github.com/Pratham733/laddu-zabardast-be/src/delivery"
	"github.com/Pratham733/laddu-zabardast-be/src/entities/user"
	"github.com/Pratham733/laddu-zabardast-be/src/invoicepdf"
)

type checkoutQuoteRequest struct {
	Items []OrderItemPacket `json:"items"`
	Pin   string            `json:"pin"`
	State string            `json:"state"`
}

type checkoutQuote struct {
	State string `json:"-"`
	invoicepdf.GSTPaise
	Subtotal      float64  `json:"subtotal"`
	TotalPaise    int64    `json:"totalPaise"`
	LineTotals    []int64  `json:"lineTotalsPaise"`
	GSTPaiseTotal int64    `json:"gstPaise"`
	Serviceable   bool     `json:"serviceable"`
	MinDays       *int     `json:"minDays"`
	MaxDays       *int     `json:"maxDays"`
	Zone          *string  `json:"zone"`
	DeliveryFee   float64  `json:"deliveryFee"`
	OrderDiscount float64  `json:"orderDiscount"`
	OfferTitle    *string  `json:"offerTitle"`
	Offers        []string `json:"offers"`
}

func quoteCheckout(_ http.ResponseWriter, r *http.Request, req checkoutQuoteRequest) (*checkoutQuote, error) {
	if _, err := user.AuthenticatedUser(r); err != nil {
		return nil, err
	}
	for _, item := range req.Items {
		if item.Quantity < 1 {
			return nil, errors.New("each item must have a positive quantity")
		}
	}
	items, subtotal, err := priceOrder(r.Context(), req.Items)
	if err != nil {
		return nil, err
	}
	return localCheckoutQuote(items, subtotal, req.State, req.Pin)
}

func localCheckoutQuote(items []OrderItem, subtotal float64, state, pin string) (*checkoutQuote, error) {
	pin = strings.TrimSpace(pin)
	state, err := delivery.StateForPIN(pin, state)
	if err != nil {
		return nil, err
	}
	if len(items) == 0 || subtotal <= 0 {
		return nil, errors.New("check your cart before placing the order")
	}
	taxItems := make([]invoicepdf.Item, 0, len(items))
	lineTotals := make([]int64, 0, len(items))
	for _, line := range items {
		taxItems = append(taxItems, invoicepdf.Item{Name: line.Name, Category: line.Category, Quantity: line.Quantity, Price: line.Price, InvoiceTax: line.InvoiceTax})
		lineTotals = append(lineTotals, int64(math.Round(line.Price*100))*int64(line.Quantity))
	}
	gst, validState := invoicepdf.ExclusiveGST(taxItems, state)
	if !validState {
		return nil, errors.New("enter a valid Indian delivery state for GST")
	}
	days := delivery.Days(pin)
	tax := gst.IGSTPaise + gst.CGSTPaise + gst.SGSTPaise
	return &checkoutQuote{
		State: state, GSTPaise: gst, GSTPaiseTotal: tax, Subtotal: subtotal, TotalPaise: int64(math.Round(subtotal*100)) + tax,
		LineTotals:  lineTotals,
		Serviceable: true, MinDays: days, MaxDays: days, Offers: []string{},
	}, nil
}
