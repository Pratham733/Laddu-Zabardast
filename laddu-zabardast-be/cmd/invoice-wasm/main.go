//go:build wasip1

package main

import (
	"encoding/json"
	"github.com/Pratham733/laddu-zabardast-be/src/invoicepdf"
	"unsafe"
)

var input, output []byte

//go:wasmexport allocate
func allocate(n uint32) uint32 {
	if n == 0 || n > 8<<20 {
		return 0
	}
	input = make([]byte, n)
	return uint32(uintptr(unsafe.Pointer(&input[0])))
}

//go:wasmexport render
func render() uint32 {
	var req struct {
		Document invoicepdf.Document
		Metadata invoicepdf.Metadata
	}
	if json.Unmarshal(input, &req) != nil {
		return 0
	}
	output = invoicepdf.Render(req.Document, req.Metadata)
	return uint32(len(output))
}

//go:wasmexport result
func result() uint32 { return uint32(uintptr(unsafe.Pointer(&output[0]))) }
func main()          {}
