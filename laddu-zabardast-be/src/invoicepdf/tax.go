package invoicepdf

import (
	"math"
	"strconv"

	"github.com/Pratham733/laddu-zabardast-be/src/invoicetax"
)

// The supplied invoice header identifies the seller in Uttar Pradesh.
const sellerStateCode = "09"

type lineTax struct {
	hsn        string
	hasRate    bool
	classified bool
	rate       float64
	unitNet    int64
	net        int64
	igst       int64
	gross      int64
}

type invoiceTax struct {
	state                   string
	lines                   []lineTax
	net, unclassified, igst int64
	cgst, sgst, roundOff    int64
	known, missing, uniform bool
	ratesComplete           bool
	rate                    float64
}

func moneyPaise(amount float64) int64 { return int64(math.Round(amount * 100)) }

func includedTax(gross int64, rate float64, local bool) int64 {
	if local {
		return 2 * int64(math.Round(float64(gross)*(rate/2)/(100+rate)))
	}
	return int64(math.Round(float64(gross) * rate / (100 + rate)))
}

func addedTax(net int64, rate float64, local bool) int64 {
	basisPoints := math.Round(rate * 100)
	if local {
		return 2 * int64(math.Round(float64(net)*basisPoints/20000))
	}
	return int64(math.Round(float64(net) * basisPoints / 10000))
}

type GSTPaise struct {
	IGSTPaise int64 `json:"igstPaise"`
	CGSTPaise int64 `json:"cgstPaise"`
	SGSTPaise int64 `json:"sgstPaise"`
}

// ExclusiveGST uses the same calculations for checkout and the archived invoice.
func ExclusiveGST(items []Item, state string) (GSTPaise, bool) {
	tax := calculateTax(Document{Items: items, ShippingDetails: Shipping{State: state}, TaxExclusive: true})
	return GSTPaise{IGSTPaise: tax.igst, CGSTPaise: tax.cgst, SGSTPaise: tax.sgst}, tax.state != ""
}

func calculateTax(order Document) invoiceTax {
	result := invoiceTax{state: invoicetax.StateCode(order.ShippingDetails.State), uniform: true, ratesComplete: len(order.Items) > 0}
	var subtotal, apportioned, runningGross int64
	firstRate := true
	for _, item := range order.Items {
		subtotal += moneyPaise(item.Price) * int64(item.Quantity)
	}
	adjustment := moneyPaise(order.DeliveryFee) - moneyPaise(order.OrderDiscount)
	for _, item := range order.Items {
		gross := moneyPaise(item.Price) * int64(item.Quantity)
		runningGross += gross
		if subtotal > 0 {
			share := int64(math.Round(float64(adjustment) * float64(runningGross) / float64(subtotal)))
			gross += share - apportioned
			apportioned = share
		}
		classification := invoicetax.ForInvoiceItem(item.InvoiceTax, item.Category, item.Name)
		line := lineTax{hsn: classification.HSNCode(), gross: gross, unitNet: moneyPaise(item.Price)}
		if classification.Valid() {
			line.hasRate, line.rate = true, *classification.GSTRate
			if firstRate {
				result.rate = line.rate
				firstRate = false
			} else if result.rate != line.rate {
				result.uniform = false
			}
		} else {
			result.ratesComplete = false
		}
		if result.state != "" && line.hasRate {
			line.classified = true
			local := result.state == sellerStateCode
			var tax int64
			if order.TaxExclusive {
				line.net = gross
				tax = addedTax(line.net, line.rate, local)
				line.gross = line.net + tax
			} else {
				tax = includedTax(gross, line.rate, local)
				line.net = gross - tax
				line.unitNet -= includedTax(line.unitNet, line.rate, local)
			}
			result.known = true
			result.net += line.net
			if local {
				result.cgst += tax / 2
				result.sgst += tax / 2
			} else {
				line.igst = tax
				result.igst += line.igst
			}
		} else {
			result.missing = true
			result.unclassified += gross
		}
		result.lines = append(result.lines, line)
	}
	result.roundOff = moneyPaise(order.TotalAmount) - subtotal - adjustment
	if order.TaxExclusive {
		result.roundOff -= result.igst + result.cgst + result.sgst
	}
	return result
}

func paiseLabel(amount int64) string { return invoiceMoney(float64(amount) / 100) }
func rateLabel(rate float64) string  { return strconv.FormatFloat(rate, 'f', -1, 64) + "%" }
