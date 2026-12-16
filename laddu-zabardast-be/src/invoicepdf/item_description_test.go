package invoicepdf

import "testing"

func TestDescribeItem(t *testing.T) {
	for _, tt := range []struct {
		item        Item
		title, unit string
	}{
		{Item{Name: "Besan", Category: "laddu", SweetenerLabel: "Jaggery", BoxSize: 9}, "Besan (Box of 9)", "Box"},
		{Item{Name: "Besan (Box of 16)", Category: "laddu"}, "Besan (Box of 16)", "Box"},
		{Item{Name: "Custom Laddu Box (16)", Box: &Box{Size: 16}}, "Custom Laddu Box (Box of 16)", "Box"},
		{Item{Name: "Mango pickle"}, "Mango pickle", "PCS"},
	} {
		title, unit := describeItem(tt.item)
		if title != tt.title || unit != tt.unit {
			t.Errorf("describeItem(%q) = %q, %q; want %q, %q", tt.item.Name, title, unit, tt.title, tt.unit)
		}
	}
}
