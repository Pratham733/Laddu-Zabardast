package delivery

import (
	_ "embed"
	"encoding/json"
	"errors"
	"slices"
	"strings"

	"github.com/Pratham733/laddu-zabardast-be/src/invoicetax"
)

//go:embed pin-states.json
var pinStatesJSON []byte

var pinStates = func() map[string]string {
	var states map[string]string
	if err := json.Unmarshal(pinStatesJSON, &states); err != nil {
		panic(err)
	}
	return states
}()

func StateForPIN(pin, state string) (string, error) {
	states := strings.Fields(pinStates[strings.TrimSpace(pin)])
	if len(states) == 0 {
		return "", errors.New("enter a recognised Indian PIN code")
	}
	code := invoicetax.StateCode(state)
	if !slices.Contains(states, code) {
		return "", errors.New("state must match the PIN code")
	}
	return invoicetax.StateName(code), nil
}
