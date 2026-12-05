package product

import (
	"errors"
	"net/http"
	"regexp"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/gorilla/mux"
	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
)

func GetProducts(w http.ResponseWriter, r *http.Request) (*GetProductsResponsePacket, error) {
	category := r.URL.Query().Get("category")
	filter := bson.M{}
	boxedLaddus := r.URL.Query().Get("pack") == "box"
	if boxedLaddus {
		filter["category"] = string(TypeLaddu)
		filter["available"] = true
	} else if category != "" && category != CategoryAll {
		filter["category"] = category
	}

	collection := getCollection()
	cursor, err := collection.Find(r.Context(), filter)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(r.Context())

	var products []Product
	if err := cursor.All(r.Context(), &products); err != nil {
		return nil, err
	}
	if boxedLaddus {
		products = slices.DeleteFunc(products, func(p Product) bool {
			count, _ := p.BoxPack(0)
			return count == 0
		})
	}

	packets := ProductsToPacketList(products)
	return &GetProductsResponsePacket{
		Products: packets,
	}, nil
}

func GetProduct(w http.ResponseWriter, r *http.Request) (*GetProductResponsePacket, error) {
	vars := mux.Vars(r)
	id := vars["id"]
	if id == "" {
		id = strings.TrimSpace(r.URL.Query().Get("productId"))
	}
	if err := validateProductId(id); err != nil {
		return nil, err
	}

	collection := getCollection()
	var prod Product
	err := collection.FindOne(r.Context(), bson.M{"_id": id}).Decode(&prod)
	if err != nil {
		return nil, errors.New("product not found")
	}

	packet := ProductToPacket(prod)
	return &GetProductResponsePacket{
		Product: packet,
	}, nil
}

func CreateProduct(w http.ResponseWriter, r *http.Request, req CreateProductRequestPacket) (*ProductActionResponsePacket, error) {
	if err := validateCreateProductReq(req); err != nil {
		return nil, err
	}

	available := true
	if req.Available != nil {
		available = *req.Available
	}

	var details *FoodDetails
	if req.FoodDetails != nil {
		clean, err := normalizeFoodDetails(*req.FoodDetails)
		if err != nil {
			return nil, err
		}
		if clean != (FoodDetails{}) {
			details = &clean
		}
	}
	variants, err := normalizeVariantDetails(req.VariantDetails)
	if err != nil {
		return nil, err
	}

	newProduct := Product{
		FoodDetails:     details,
		VariantDetails:  variants,
		BestSeller:      req.BestSeller,
		NewArrival:      req.NewArrival,
		SweetenerPrices: req.SweetenerPrices,
		ID:              uuid.NewString(),
		Key:             GenerateProductKey(req.Name),
		Name:            strings.TrimSpace(req.Name),
		Description:     strings.TrimSpace(req.Description),
		Price:           req.Price,
		ImageUrl:        strings.TrimSpace(req.ImageUrl),
		Category:        strings.TrimSpace(req.Category),
		Available:       available,
		Weight:          strings.TrimSpace(req.Weight),
		PackSizes:       req.PackSizes,
		InvoiceTax:      req.InvoiceTax,
	}

	collection := getCollection()
	_, err = collection.InsertOne(r.Context(), newProduct)
	if err != nil {
		return nil, err
	}

	allProducts := fetchAllProducts(r.Context())
	productPacket := ProductToPacket(newProduct)

	w.WriteHeader(http.StatusCreated)
	return &ProductActionResponsePacket{
		Product:  &productPacket,
		Products: allProducts,
		Success:  true,
		Message:  "Product created successfully",
	}, nil
}

func UpdateProduct(w http.ResponseWriter, r *http.Request, req UpdateProductRequestPacket) (*ProductActionResponsePacket, error) {
	vars := mux.Vars(r)
	id := vars["id"]
	updates, err := validateUpdateProductReq(id, req)
	if err != nil {
		return nil, err
	}

	collection := getCollection()
	filter := bson.M{"_id": id}
	if req.Category != nil || req.Weight != nil || req.PackSizes != nil {
		var current Product
		if err := collection.FindOne(r.Context(), filter).Decode(&current); err != nil {
			return nil, err
		}
		category, label, packs := current.Category, current.Weight, current.PackSizes
		if value, ok := updates["category"].(string); ok {
			category = value
		}
		if value, ok := updates["weight"].(string); ok {
			label = value
		}
		if req.PackSizes != nil {
			packs = *req.PackSizes
		}
		if category != current.Category || label != current.Weight || !slices.EqualFunc(packs, current.PackSizes, func(a, b PackSize) bool {
			return strings.TrimSpace(a.Label) == strings.TrimSpace(b.Label)
		}) {
			if err := validateLadduMeasurement(category, label, packs); err != nil {
				return nil, err
			}
		}
		filter["category"] = current.Category
		filter["packSizes"] = current.PackSizes
		filter["weight"] = current.Weight
		if current.Weight == "" {
			filter["weight"] = bson.M{"$in": []any{nil, ""}}
		}
	}
	result, err := collection.UpdateOne(r.Context(), filter, bson.M{"$set": updates})
	if err != nil {
		return nil, err
	}
	if result.MatchedCount == 0 {
		return nil, errors.New("product changed or was removed, refresh and retry")
	}

	var updated Product
	if err := collection.FindOne(r.Context(), bson.M{"_id": id}).Decode(&updated); err != nil {
		return nil, err
	}
	allProducts := fetchAllProducts(r.Context())
	productPacket := ProductToPacket(updated)

	return &ProductActionResponsePacket{
		Product:  &productPacket,
		Products: allProducts,
		Success:  true,
		Message:  "Product updated successfully",
	}, nil
}

func DeleteProduct(w http.ResponseWriter, r *http.Request) (*ProductActionResponsePacket, error) {
	vars := mux.Vars(r)
	id := vars["id"]
	if err := validateProductId(id); err != nil {
		return nil, err
	}

	collection := getCollection()
	result, err := collection.DeleteOne(r.Context(), bson.M{"_id": id})
	if err != nil {
		return nil, err
	}
	if result.DeletedCount == 0 {
		return nil, errors.New("product not found")
	}

	allProducts := fetchAllProducts(r.Context())
	return &ProductActionResponsePacket{
		Products: allProducts,
		Success:  true,
		Message:  "Product deleted successfully",
	}, nil
}

func SearchProducts(w http.ResponseWriter, r *http.Request) (*GetProductsResponsePacket, error) {
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	if err := validateSearchQuery(query); err != nil {
		return nil, err
	}

	collection := getCollection()
	filter := bson.M{"name": bson.M{"$regex": regexp.QuoteMeta(query), "$options": "i"}}
	opts := options.Find().SetLimit(10)

	cursor, err := collection.Find(r.Context(), filter, opts)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(r.Context())

	var products []Product
	if err := cursor.All(r.Context(), &products); err != nil {
		return nil, err
	}

	packets := ProductsToPacketList(products)
	return &GetProductsResponsePacket{
		Products: packets,
	}, nil
}
