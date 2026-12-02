package invoicepdf

import (
	"bytes"
	"compress/zlib"
	_ "embed"
	"encoding/binary"
)

// The two strips were rendered from the supplied invoice. The sample buyer and
// billing values were removed before embedding the header.
//
//go:embed assets/invoice-template-header.png
var headerPNG []byte

//go:embed assets/invoice-template-footer.png
var footerPNG []byte

var headerStrip = readStrip(headerPNG)
var footerStrip = readStrip(footerPNG)

type templateStrip struct {
	width, height int
	palette, data []byte
}

// Indexed PNG image data uses the same row predictors as PDF. Reuse the
// compressed data so the Worker can draw the template without decoding pixels.
func readStrip(raw []byte) templateStrip {
	var strip templateStrip
	for rest := raw[8:]; len(rest) >= 12; {
		n := int(binary.BigEndian.Uint32(rest))
		if n > len(rest)-12 {
			break
		}
		chunk := rest[8 : 8+n]
		switch string(rest[4:8]) {
		case "IHDR":
			strip.width = int(binary.BigEndian.Uint32(chunk))
			strip.height = int(binary.BigEndian.Uint32(chunk[4:]))
			if chunk[8] != 4 || chunk[9] != 3 || chunk[12] != 0 {
				panic("invoice strips must use non-interlaced 4-bit indexed PNG")
			}
		case "PLTE":
			strip.palette = chunk
		case "IDAT":
			strip.data = append(strip.data, chunk...)
		}
		rest = rest[12+n:]
	}
	if strip.width < 1 || strip.height < 1 || len(strip.palette) < 3 || len(strip.data) == 0 {
		panic("invalid embedded invoice template")
	}
	return strip
}

func deflatePDF(data []byte) []byte {
	var buf bytes.Buffer
	encoder := zlib.NewWriter(&buf)
	// Writing to a bytes.Buffer cannot fail.
	_, _ = encoder.Write(data)
	_ = encoder.Close()
	return buf.Bytes()
}
