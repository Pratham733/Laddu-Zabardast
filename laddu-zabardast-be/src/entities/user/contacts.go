package user

import (
	"net/http"
	"strings"

	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
)

type userContact struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Email string `json:"email"`
	Phone string `json:"phone"`
}

type userContactsResponse struct {
	Users []userContact `json:"users"`
}

func getUserContacts(w http.ResponseWriter, r *http.Request) (*userContactsResponse, error) {
	w.Header().Set("Cache-Control", "private, no-store")
	cursor, err := getCollection().Find(r.Context(), bson.M{}, options.Find().
		SetProjection(bson.M{"firstName": 1, "lastName": 1, "email": 1, "phone": 1, "addresses.phone": 1, "addresses.isDefault": 1}).
		SetSort(bson.D{{Key: "firstName", Value: 1}, {Key: "lastName", Value: 1}, {Key: "email", Value: 1}}))
	if err != nil {
		return nil, err
	}
	defer cursor.Close(r.Context())

	contacts := make([]userContact, 0)
	for cursor.Next(r.Context()) {
		var account User
		if err := cursor.Decode(&account); err != nil {
			return nil, err
		}
		phone := strings.TrimSpace(account.Phone)
		if phone == "" {
			phone = addressContactPhone(account.Addresses)
		}
		contacts = append(contacts, userContact{
			ID: account.ID, Name: strings.TrimSpace(account.FirstName + " " + account.LastName), Email: account.Email, Phone: phone,
		})
	}
	return &userContactsResponse{Users: contacts}, cursor.Err()
}

func addressContactPhone(addresses []Address) string {
	var first string
	for _, address := range addresses {
		phone := strings.TrimSpace(address.Phone)
		if phone == "" {
			continue
		}
		if address.IsDefault {
			return phone
		}
		if first == "" {
			first = phone
		}
	}
	return first
}
