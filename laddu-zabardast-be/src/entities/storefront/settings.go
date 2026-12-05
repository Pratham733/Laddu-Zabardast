package storefront

import (
	"errors"
	"net/http"
	"slices"

	utils "github.com/Pratham733/laddu-zabardast-be/src"
	"github.com/Pratham733/laddu-zabardast-be/src/config"
	"github.com/Pratham733/laddu-zabardast-be/src/db"
	"github.com/Pratham733/laddu-zabardast-be/src/delivery"
	"github.com/Pratham733/laddu-zabardast-be/src/entities/user"
	"github.com/gorilla/mux"
	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
)

var shortcuts = []string{"bestsellers", "new", "all", "laddu", "pickle", "gifts", "custom-box"}

type Settings struct {
	HiddenShortcuts []string `json:"hiddenShortcuts" bson:"hiddenShortcuts"`
}

func RegisterRoutes(r *mux.Router) {
	r.HandleFunc("/storefront/contact", utils.WithResponse(func(http.ResponseWriter, *http.Request) (config.SupportContact, error) {
		return config.StoreSupport(), nil
	})).Methods("GET", "OPTIONS")
	r.HandleFunc("/storefront/settings", utils.WithResponse(getSettings)).Methods("GET", "OPTIONS")
	r.HandleFunc("/storefront/settings", user.AdminOnly(utils.WithBodyAndResponse(saveSettings))).Methods("PUT", "OPTIONS")
	r.HandleFunc("/storefront/enquiries", submitEnquiry).Methods("POST", "OPTIONS")
	r.HandleFunc("/delivery/quote", utils.WithResponse(localDeliveryQuote)).Methods("GET", "OPTIONS")
}

func localDeliveryQuote(_ http.ResponseWriter, r *http.Request) (map[string]any, error) {
	pin := r.URL.Query().Get("pin")
	if !delivery.ValidPIN(pin) {
		return nil, errors.New("enter a valid six-digit Indian PIN code")
	}
	return map[string]any{
		"zone": nil, "minDays": delivery.Days(pin), "maxDays": delivery.Days(pin), "serviceable": true,
		"deliveryFee": 0, "orderDiscount": 0, "offerTitle": nil, "offers": []any{},
	}, nil
}

func getSettings(_ http.ResponseWriter, r *http.Request) (*Settings, error) {
	settings := Settings{HiddenShortcuts: []string{}}
	err := db.GetCollection(db.DefaultDB, "storefrontSettings").
		FindOne(r.Context(), bson.M{"_id": "home"}).Decode(&settings)
	if err != nil && !errors.Is(err, mongo.ErrNoDocuments) {
		return nil, err
	}
	return &settings, nil
}

func saveSettings(_ http.ResponseWriter, r *http.Request, settings Settings) (*Settings, error) {
	if settings.HiddenShortcuts == nil {
		return nil, errors.New("hiddenShortcuts must be an array")
	}
	seen := make(map[string]bool)
	for _, key := range settings.HiddenShortcuts {
		if !slices.Contains(shortcuts, key) || seen[key] {
			return nil, errors.New("invalid or duplicate storefront shortcut")
		}
		seen[key] = true
	}
	_, err := db.GetCollection(db.DefaultDB, "storefrontSettings").UpdateOne(
		r.Context(), bson.M{"_id": "home"}, bson.M{"$set": settings}, options.UpdateOne().SetUpsert(true),
	)
	if err != nil {
		return nil, err
	}
	return &settings, nil
}
