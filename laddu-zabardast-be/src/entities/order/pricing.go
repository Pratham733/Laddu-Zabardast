package order

import (
	"context"
	"errors"
	"fmt"
	"math"
	"strings"

	"github.com/Pratham733/laddu-zabardast-be/src/entities/box"
	"github.com/Pratham733/laddu-zabardast-be/src/entities/product"
	"github.com/Pratham733/laddu-zabardast-be/src/invoicetax"
)

func priceOrder(ctx context.Context, items []OrderItemPacket) ([]OrderItem, float64, error) {
	ids := make([]string, 0, len(items))
	for _, item := range items {
		if item.Box != nil {
			ids = item.Box.AppendProductIDs(ids)
		} else {
			ids = append(ids, strings.TrimSpace(item.ProductID))
		}
	}
	catalog, err := product.AvailableByID(ctx, ids)
	if err != nil {
		return nil, 0, err
	}

	priced := make([]OrderItem, 0, len(items))
	var totalCents float64
	for _, item := range items {
		line, err := priceOrderLine(item, catalog)
		if err != nil {
			return nil, 0, err
		}
		totalCents += math.Round(line.Price*100) * float64(line.Quantity)
		priced = append(priced, line)
	}
	return priced, totalCents / 100, nil
}

func priceOrderLine(item OrderItemPacket, catalog map[string]product.Product) (OrderItem, error) {
	if item.Box != nil {
		return priceCustomBoxLine(item, catalog)
	}

	id := strings.TrimSpace(item.ProductID)
	p, ok := catalog[id]
	if !ok {
		return OrderItem{}, fmt.Errorf("product %s is unavailable", id)
	}
	p, err := p.WithPackSize(item.PackID)
	if err != nil {
		return OrderItem{}, err
	}
	choice, price, err := p.UnitPrice(item.Sweetener)
	if err != nil {
		return OrderItem{}, err
	}
	return OrderItem{
		ID: product.PackLineID(p.ID, item.PackID, choice), ProductID: p.ID, PackID: item.PackID, Name: p.Name, Sweetener: choice,
		Price: math.Round(price*100) / 100, BoxSize: product.BoxPieceCount(p.Weight), Quantity: item.Quantity, ImageUrl: p.ImageUrl, Category: p.Category,
		InvoiceTax: invoicetax.ForInvoiceItem(p.InvoiceTax, p.Category, ""),
	}, nil
}

func priceCustomBoxLine(item OrderItemPacket, catalog map[string]product.Product) (OrderItem, error) {
	if item.PackID != "" {
		return OrderItem{}, errors.New("invalid custom box line")
	}
	custom, err := box.Price(*item.Box, catalog)
	if err != nil {
		return OrderItem{}, err
	}
	return OrderItem{
		ID: custom.ID, Name: custom.Selection.Name(), Category: string(product.TypeLaddu), Quantity: item.Quantity,
		Price: custom.Price, Box: &custom.Selection, Sweetener: custom.Selection.Sweetener, InvoiceTax: invoicetax.CustomBox(),
	}, nil
}
