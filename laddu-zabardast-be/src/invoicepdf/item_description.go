package invoicepdf

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

var boxSizeSuffix = regexp.MustCompile(`(?i)\s+\((?:box of\s+)?([1-9][0-9]*)\)$`)

func describeItem(item Item) (title, unit string) {
	title = strings.TrimSpace(item.Name)
	if title == "" {
		title = "Item"
	}
	if !strings.EqualFold(item.Category, "laddu") && item.Box == nil {
		return title, "PCS"
	}

	size := item.BoxSize
	if item.Box != nil && item.Box.Size > 0 {
		size = item.Box.Size
	}
	if suffix := boxSizeSuffix.FindStringSubmatch(title); suffix != nil {
		title = strings.TrimSuffix(title, suffix[0])
		if size == 0 {
			size, _ = strconv.Atoi(suffix[1])
		}
	}
	if size > 0 {
		title = fmt.Sprintf("%s (Box of %d)", title, size)
	}
	return title, "Box"
}
