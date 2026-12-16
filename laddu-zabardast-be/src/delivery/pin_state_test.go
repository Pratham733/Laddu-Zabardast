package delivery

import "testing"

func TestStateForPIN(t *testing.T) {
	for _, test := range []struct{ pin, state, want string }{
		{"110001", "07", "Delhi"},
		{"201301", "UP", "Uttar Pradesh"},
		{"110001", "Uttar Pradesh", ""},
		{"999999", "Telangana", ""},
		{"605014", "Tamil Nadu", "Tamil Nadu"},
		{"605014", "Puducherry", "Puducherry"},
		{"605014", "Delhi", ""},
	} {
		name, err := StateForPIN(test.pin, test.state)
		if name != test.want || (err != nil) != (test.want == "") {
			t.Errorf("PIN %s / %s: got %q, %v; want %q", test.pin, test.state, name, err, test.want)
		}
	}
}
