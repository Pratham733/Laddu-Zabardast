package delivery

import (
	_ "embed"
	"encoding/json"
	"regexp"
)

//go:embed delivery-days.json
var deliveryDaysJSON []byte

var prefixDays = func() map[string]int {
	var values map[string]int
	if err := json.Unmarshal(deliveryDaysJSON, &values); err != nil {
		panic(err)
	}
	return values
}()

var pinPattern = regexp.MustCompile(`^[1-9][0-9]{5}$`)

func ValidPIN(pin string) bool { return pinPattern.MatchString(pin) }

func Days(pin string) *int {
	if ValidPIN(pin) {
		for length := len(pin); length > 0; length-- {
			if days := prefixDays[pin[:length]]; days > 0 {
				return &days
			}
		}
	}
	return nil
}
