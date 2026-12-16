package invoicepdf

import (
	"bytes"
	"fmt"
	"math"
	"strings"

	"github.com/Pratham733/laddu-zabardast-be/src/invoicetax"
)

const (
	invoicePageStart  = 608
	invoiceItemHeader = 34
	pageWidth         = 612
	pageHeight        = 792
	leftEdge          = 30
	rightEdge         = 582
	minItemY          = 48
	templateFooterTop = 232
	ink               = "0.08 0.08 0.08"
	navy              = "0.08 0.16 0.30"
	gray              = "0.92 0.93 0.94"
	line              = "0.69 0.70 0.71"
)

type invoiceLayout struct {
	invoice Metadata
	order   Document
	tax     invoiceTax
	pages   []*bytes.Buffer
	page    *bytes.Buffer
	y       int
}

// PDF base fonts use WinAnsi. Use an octal escape for extended characters and
// keep user-provided text inside a single PDF string literal.
func pdfLiteral(text string) string {
	var out strings.Builder
	for _, r := range text {
		switch {
		case r == '\\' || r == '(' || r == ')':
			out.WriteByte('\\')
			out.WriteRune(r)
		case r >= 32 && r <= 126:
			out.WriteRune(r)
		case r >= 160 && r <= 255:
			fmt.Fprintf(&out, "\\%03o", r)
		case r == '’' || r == '‘':
			out.WriteByte('\'')
		case r == '“' || r == '”':
			out.WriteByte('"')
		case r == '–' || r == '—':
			out.WriteByte('-')
		default:
			out.WriteByte('?')
		}
	}
	return out.String()
}

func textAt(page *bytes.Buffer, x float64, y, size int, font, color, text string) {
	fmt.Fprintf(page, "BT /%s %d Tf %s rg 1 0 0 1 %.2f %d Tm (%s) Tj ET\n", font, size, color, x, y, pdfLiteral(text))
}

func rect(page *bytes.Buffer, x, y, w, h int, color string) {
	fmt.Fprintf(page, "%s rg %d %d %d %d re f\n", color, x, y, w, h)
}

// Use exact Helvetica widths for digits and separators (the amount columns).
// For running text, use conservative widths when deciding where to wrap.
func textWidth(s string, size int) float64 {
	var width float64
	for _, r := range s {
		switch {
		case r >= '0' && r <= '9':
			width += 0.556
		case r == '.' || r == ',' || r == ' ':
			width += 0.278
		case r == 'W' || r == 'M' || r == 'w' || r == 'm':
			width += 0.96
		case r >= 'a' && r <= 'z':
			width += 0.65
		default:
			width += 0.9
		}
	}
	return width * float64(size)
}

func wrapInvoiceText(s string, size, maxWidth int) []string {
	s = strings.Join(strings.Fields(s), " ")
	var lines []string
	for s != "" {
		lastBreak, end := -1, len(s)
		for i, r := range s {
			if textWidth(s[:i+len(string(r))], size) > float64(maxWidth) {
				end = i
				if lastBreak > 0 {
					end = lastBreak
				}
				break
			}
			if r == ' ' {
				lastBreak = i
			}
		}
		lines = append(lines, strings.TrimSpace(s[:end]))
		s = strings.TrimSpace(s[end:])
	}
	return lines
}

func boxAt(page *bytes.Buffer, x, y, w, h int) {
	fmt.Fprintf(page, "0.12 0.12 0.12 RG 0.7 w %d %d %d %d re S\n", x, y, w, h)
}

func (d *invoiceLayout) startPage() {
	d.page = new(bytes.Buffer)
	d.pages = append(d.pages, d.page)
	// On later pages the header ends after the seller and invoice details.
	if len(d.pages) > 1 {
		fmt.Fprint(d.page, "q 0 634 612 158 re W n ")
	}
	fmt.Fprint(d.page, "q 556 0 0 143 28 617 cm /Header Do Q\n")
	if len(d.pages) > 1 {
		fmt.Fprint(d.page, "Q\n")
	}
	place := strings.TrimSpace(d.order.ShippingDetails.State)
	if name := invoicetax.StateName(d.tax.state); name != "" {
		place = d.tax.state + " - " + name
		if d.tax.state != sellerStateCode {
			place += " (Inter-State)"
		}
	}
	rows := wrapBlock(nonEmpty(
		"Invoice No.: "+d.invoice.Number,
		"Invoice Date: "+d.invoice.IssuedAt.In(invoiceZone).Format("02-Jan-2006"),
		"Place of Supply: "+place,
		"Reverse Charge: No",
		"Transport Mode: Road / Courier",
	), 8, 225)
	for i, detail := range rows {
		textAt(d.page, 344, 706-i*11, 8, "F1", ink, detail)
	}
	if len(d.pages) > 1 {
		textAt(d.page, 344, 646, 8, "F2", ink, "Continued")
	}
	d.y = invoicePageStart
}

func wrapBlock(lines []string, fontSize, width int) []string {
	var result []string
	for _, line := range lines {
		result = append(result, wrapInvoiceText(line, fontSize, width)...)
	}
	return result
}

func (d *invoiceLayout) orderDetails() {
	shipping := d.order.ShippingDetails
	addr := shipping.Address
	if addr == "" {
		addr = shipping.Street
	}
	postal := shipping.PostalCode
	if postal == "" {
		postal = shipping.Zip
	}
	address := strings.Join(nonEmpty(addr, shipping.City, shipping.State, postal, shipping.Country), ", ")
	lines := wrapBlock(nonEmpty(shipping.Name, address, shipping.Email, shipping.Phone), 8, 219)
	if d.tax.state != "" {
		lines = append(lines, wrapInvoiceText("State / Code: "+invoicetax.StateName(d.tax.state)+" / "+d.tax.state, 8, 219)...)
	}
	first := true
	for len(lines) != 0 || first {
		top := 617
		minHeight := 75
		if !first {
			top = d.y
			minHeight = 36
			textAt(d.page, 41, top-10, 8, "F2", navy, "DETAILS OF RECEIVER / BILLED TO:")
			textAt(d.page, 344, top-10, 8, "F2", navy, "DETAILS OF CONSIGNEE / SHIPPED TO:")
			top -= 17
		}
		take := min(len(lines), (top-minItemY-12)/11)
		height := max(minHeight, 12+take*11)
		for _, x := range []int{35, 338, 576} {
			rect(d.page, x, top-height, 1, height, ink)
		}
		rect(d.page, 35, top-height, 542, 1, ink)
		for i, detail := range lines[:take] {
			textAt(d.page, 41, top-8-i*11, 8, "F1", ink, detail)
			textAt(d.page, 344, top-8-i*11, 8, "F1", ink, detail)
		}
		lines = lines[take:]
		if len(lines) == 0 {
			d.y = top - height - 44
			return
		}
		d.startPage()
		first = false
	}
}

func nonEmpty(values ...string) []string {
	var result []string
	for _, value := range values {
		if value = strings.TrimSpace(value); value != "" {
			result = append(result, value)
		}
	}
	return result
}

func paymentLabel(status string) string {
	switch strings.ToLower(status) {
	case "paid", "completed":
		return "Payment received"
	case "pending":
		return "Payment pending"
	case "failed":
		return "Payment failed"
	default:
		return status
	}
}

var itemEdges = [...]int{leftEdge, 55, 209, 262, 297, 331, 388, 465, 523, rightEdge}

func itemGrid(page *bytes.Buffer, bottom, top int) {
	boxAt(page, leftEdge, bottom, rightEdge-leftEdge, top-bottom)
	for _, x := range itemEdges[1 : len(itemEdges)-1] {
		rect(page, x, bottom, 1, top-bottom, line)
	}
}

func (d *invoiceLayout) itemHeader() {
	if d.y < 132 {
		d.startPage()
	}
	top := d.y
	d.y -= invoiceItemHeader
	rect(d.page, leftEdge, d.y, rightEdge-leftEdge, invoiceItemHeader, gray)
	itemGrid(d.page, d.y, top)
	taxColumn := "IGST"
	if d.tax.state != "" && d.tax.state != sellerStateCode && d.tax.uniform && d.tax.ratesComplete {
		taxColumn += " (@" + rateLabel(d.tax.rate) + ")"
	}
	for i, title := range []string{"S.N.", "Description of Goods / Services", "HSN/SAC", "Qty", "Unit", "Rate", "Taxable Value", taxColumn, "Total"} {
		textAt(d.page, float64(itemEdges[i]+5), top-16, 8, "F2", ink, title)
	}
	rect(d.page, leftEdge, top-4, rightEdge-leftEdge, 4, ink)
	for _, column := range []int{5, 6, 8} {
		textAt(d.page, float64(itemEdges[column]+5), top-27, 7, "F1", ink, "(INR)")
	}
}

func (d *invoiceLayout) item(index int, item Item) {
	tax := d.tax.lines[index-1]
	title, unit := describeItem(item)
	details := []string{title}
	if unit != "Box" && item.SweetenerLabel != "" {
		details = append(details, item.SweetenerLabel)
	}
	if tax.hasRate && (!d.tax.uniform || !d.tax.ratesComplete) {
		details = append(details, "GST rate: "+rateLabel(tax.rate))
	}
	if item.Box != nil {
		for _, laddu := range item.Box.Items {
			details = append(details, fmt.Sprintf("%d x %s per box", laddu.Quantity, laddu.Name))
		}
	}
	lines := wrapBlock(details, 9, itemEdges[2]-itemEdges[1]-12)
	const leading, padding = 13, 10
	const fullPageCapacity = (invoicePageStart - invoiceItemHeader - minItemY - padding) / leading
	if height := padding + len(lines)*leading; len(lines) <= fullPageCapacity && d.y-height < minItemY {
		d.startPage()
		d.itemHeader()
	}
	first := true
	for len(lines) > 0 {
		space := (d.y - minItemY - 10) / leading
		if space < 1 {
			d.startPage()
			d.itemHeader()
			continue
		}
		take := min(space, len(lines))
		height := padding + leading*take
		itemGrid(d.page, d.y-height, d.y)
		for i, detail := range lines[:take] {
			textAt(d.page, float64(itemEdges[1]+5), d.y-16-i*leading, 9, "F1", ink, detail)
		}
		if first {
			hsn, taxable, igst := "-", "-", "-"
			if tax.hsn != "" {
				hsn = tax.hsn
			}
			if tax.classified {
				taxable, igst = paiseLabel(tax.net), paiseLabel(tax.igst)
			}
			values := [...]string{fmt.Sprint(index), hsn, fmt.Sprint(item.Quantity), unit, paiseLabel(tax.unitNet), taxable, igst, paiseLabel(tax.gross)}
			for i, column := range []int{0, 2, 3, 4, 5, 6, 7, 8} {
				value := values[i]
				x := float64(itemEdges[column+1]-5) - textWidth(value, 8)
				textAt(d.page, x, d.y-16, 8, "F1", ink, value)
			}
		}
		first = false
		d.y -= height
		lines = lines[take:]
	}
}

func invoiceMoney(amount float64) string {
	whole, cents, ok := strings.Cut(fmt.Sprintf("%.2f", amount), ".")
	negative := strings.HasPrefix(whole, "-")
	whole = strings.TrimPrefix(whole, "-")
	if !ok {
		return fmt.Sprint(amount)
	}
	var formatted strings.Builder
	if negative {
		formatted.WriteByte('-')
	}
	for i := range len(whole) {
		if i > 0 && (len(whole)-i)%3 == 0 {
			formatted.WriteByte(',')
		}
		formatted.WriteByte(whole[i])
	}
	formatted.WriteByte('.')
	formatted.WriteString(cents)
	return formatted.String()
}

func invoiceWords(n int64) string {
	small := [...]string{"zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
		"ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"}
	tens := [...]string{"", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"}
	if n < 20 {
		return small[n]
	}
	if n < 100 {
		if n%10 == 0 {
			return tens[n/10]
		}
		return tens[n/10] + "-" + small[n%10]
	}
	for _, unit := range []struct {
		scale int64
		name  string
	}{{10000000, "crore"}, {100000, "lakh"}, {1000, "thousand"}, {100, "hundred"}} {
		if n >= unit.scale {
			prefix := invoiceWords(n/unit.scale) + " " + unit.name
			if n%unit.scale != 0 {
				prefix += " " + invoiceWords(n%unit.scale)
			}
			return prefix
		}
	}
	return ""
}

func invoiceTotalWords(total float64) string {
	if total < 0 || math.IsNaN(total) || total >= float64(math.MaxInt64)/100 {
		return "INR " + invoiceMoney(total)
	}
	paise := int64(math.Round(total * 100))
	words := "Indian rupees " + invoiceWords(paise/100)
	if paise%100 != 0 {
		words += " and " + invoiceWords(paise%100) + " paise"
	}
	return words + " only"
}

func (d *invoiceLayout) totals(ord Document) {
	method := ord.PaymentMethod
	switch strings.ToLower(method) {
	case "cod", "cash":
		method = "Cash on delivery"
	case "upi":
		method = "UPI"
	}
	subtotal := ord.Subtotal
	if subtotal == 0 {
		subtotal = ord.TotalAmount
	}
	type totalRow struct{ label, value string }
	var rows []totalRow
	if !d.tax.known || ord.DeliveryFee != 0 || ord.OrderDiscount != 0 {
		rows = append(rows, totalRow{"Items subtotal", invoiceMoney(subtotal)})
	}
	if ord.DeliveryFee != 0 {
		rows = append(rows, totalRow{"Delivery charge (included in item totals)", invoiceMoney(ord.DeliveryFee)})
	}
	if ord.OrderDiscount != 0 {
		rows = append(rows, totalRow{"Offer discount (included in item totals)", invoiceMoney(-ord.OrderDiscount)})
	}
	if d.tax.known {
		rows = append(rows, totalRow{"Total taxable amount", paiseLabel(d.tax.net)})
	}
	if d.tax.missing {
		rows = append(rows, totalRow{"Amount pending GST details", paiseLabel(d.tax.unclassified)})
	}
	label := func(name, abbreviation string, rate float64) string {
		if d.tax.uniform && d.tax.ratesComplete {
			return name + " - " + abbreviation + " (@" + rateLabel(rate) + ")"
		}
		return name + " (" + abbreviation + ")"
	}
	value := func(amount int64) string {
		if d.tax.known {
			return paiseLabel(amount)
		}
		return "-"
	}
	rows = append(rows, []totalRow{
		{label("Integrated GST", "IGST", d.tax.rate), value(d.tax.igst)},
		{label("Central GST", "CGST", d.tax.rate/2), value(d.tax.cgst)},
		{label("State GST", "SGST", d.tax.rate/2), value(d.tax.sgst)},
		{"Round Off", paiseLabel(d.tax.roundOff)},
		{"Invoice Total (INR)", invoiceMoney(ord.TotalAmount)},
	}...)
	words := wrapInvoiceText("Invoice Value (in words): "+invoiceTotalWords(ord.TotalAmount), 9, rightEdge-leftEdge-14)
	const rowHeight = 12
	const paymentSpace = 18
	const wordsPadding = 10
	if d.y < templateFooterTop+paymentSpace+wordsPadding+rowHeight*(len(rows)+len(words)) {
		d.startPage()
	}
	for i, entry := range rows {
		if i == len(rows)-1 {
			rect(d.page, leftEdge, d.y-rowHeight, rightEdge-leftEdge, rowHeight, gray)
		}
		boxAt(d.page, leftEdge, d.y-rowHeight, rightEdge-leftEdge, rowHeight)
		rect(d.page, 523, d.y-rowHeight, 1, rowHeight, line)
		textAt(d.page, 516-textWidth(entry.label, 8), d.y-9, 8, "F2", ink, entry.label)
		textAt(d.page, rightEdge-5-textWidth(entry.value, 8), d.y-9, 8, "F1", ink, entry.value)
		d.y -= rowHeight
	}
	if payment := strings.Join(nonEmpty(method, paymentLabel(ord.PaymentStatus)), " - "); payment != "" {
		textAt(d.page, leftEdge+5, d.y-12, 8, "F1", ink, payment)
	}
	d.y -= paymentSpace
	height := wordsPadding + rowHeight*len(words)
	boxAt(d.page, 33, d.y-height, 546, height)
	for i, entry := range words {
		textAt(d.page, 38, d.y-13-i*12, 9, "F2", ink, entry)
	}
	fmt.Fprint(d.page, "q 556 0 0 152 28 80 cm /Footer Do Q\n")
}

func Render(ord Document, invoice Metadata) []byte {
	d := invoiceLayout{invoice: invoice, order: ord, tax: calculateTax(ord)}
	d.startPage()
	d.orderDetails()
	d.itemHeader()
	for i, item := range ord.Items {
		d.item(i+1, item)
	}
	d.totals(ord)
	if len(d.pages) > 1 {
		for i, page := range d.pages {
			textAt(page, 488, 32, 9, "F1", ink, fmt.Sprintf("Page %d of %d", i+1, len(d.pages)))
		}
	}
	return encodeInvoicePDF(d.pages)
}

func encodeInvoicePDF(pages []*bytes.Buffer) []byte {
	var pdf bytes.Buffer
	pdf.WriteString("%PDF-1.4\n")
	const headerID, footerID, firstPageID = 5, 6, 7
	offsets := make([]int, firstPageID+2*len(pages))
	writeObject := func(id int, format string, args ...any) {
		offsets[id] = pdf.Len()
		fmt.Fprintf(&pdf, "%d 0 obj\n", id)
		fmt.Fprintf(&pdf, format, args...)
		pdf.WriteString("\nendobj\n")
	}

	var kids strings.Builder
	for i := range pages {
		fmt.Fprintf(&kids, "%d 0 R ", firstPageID+2*i)
	}
	writeObject(1, "<< /Type /Catalog /Pages 2 0 R >>")
	writeObject(2, "<< /Type /Pages /Kids [%s] /Count %d >>", kids.String(), len(pages))
	writeObject(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
	writeObject(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>")
	for i, strip := range []templateStrip{headerStrip, footerStrip} {
		writeObject(headerID+i, "<< /Type /XObject /Subtype /Image /Width %d /Height %d /ColorSpace [/Indexed /DeviceRGB %d <%x>] /BitsPerComponent 4 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 1 /BitsPerComponent 4 /Columns %d >> /Length %d >>\nstream\n%s\nendstream",
			strip.width, strip.height, len(strip.palette)/3-1, strip.palette, strip.width, len(strip.data), strip.data)
	}
	for i, page := range pages {
		id := firstPageID + 2*i
		writeObject(id, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d %d] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Header %d 0 R /Footer %d 0 R >> >> /Contents %d 0 R >>", pageWidth, pageHeight, headerID, footerID, id+1)
		compressed := deflatePDF(page.Bytes())
		writeObject(id+1, "<< /Filter /FlateDecode /Length %d >>\nstream\n%s\nendstream", len(compressed), compressed)
	}
	xrefOffset := pdf.Len()
	fmt.Fprintf(&pdf, "xref\n0 %d\n0000000000 65535 f \n", len(offsets))
	for _, offset := range offsets[1:] {
		fmt.Fprintf(&pdf, "%010d 00000 n \n", offset)
	}
	fmt.Fprintf(&pdf, "trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n", len(offsets), xrefOffset)
	return pdf.Bytes()
}
