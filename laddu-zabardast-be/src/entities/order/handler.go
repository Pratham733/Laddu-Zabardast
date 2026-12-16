package order

import (
	"context"
	"errors"
	"log"
	"math"
	"net/http"
	"strings"
	"time"

	utils "github.com/Pratham733/laddu-zabardast-be/src"
	"github.com/Pratham733/laddu-zabardast-be/src/entities/user"
	"github.com/google/uuid"
	"github.com/gorilla/mux"
	"go.mongodb.org/mongo-driver/v2/bson"
)

func GetOrders(w http.ResponseWriter, r *http.Request) (*GetAllOrdersResponsePacket, error) {
	filter, err := orderAccessFilter(r)
	if err != nil {
		return nil, err
	}
	collection := getCollection()
	if email := strings.TrimSpace(r.URL.Query().Get("email")); len(filter) == 0 && email != "" {
		filter["email"] = email
	}

	cursor, err := collection.Find(r.Context(), filter)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(r.Context())

	var orders []Order
	if err := cursor.All(r.Context(), &orders); err != nil {
		return nil, err
	}

	packets := OrdersToPacketList(orders)
	return &GetAllOrdersResponsePacket{
		Orders:  packets,
		Message: "Orders fetched successfully",
	}, nil
}

func GetOrder(w http.ResponseWriter, r *http.Request) (*GetOrderResponsePacket, error) {
	vars := mux.Vars(r)
	id := vars["id"]
	if err := validateOrderId(id); err != nil {
		return nil, err
	}

	filter, err := orderAccessFilter(r)
	if err != nil {
		return nil, err
	}
	filter["_id"] = id
	var ord Order
	err = getCollection().FindOne(r.Context(), filter).Decode(&ord)
	if err != nil {
		return nil, errors.New("order not found")
	}

	packet := OrderToPacket(ord)
	return &GetOrderResponsePacket{
		Order:   packet,
		Message: "Order fetched successfully",
	}, nil
}

func CreateOrder(w http.ResponseWriter, r *http.Request, req CreateOrderRequestPacket) (*CreateOrderResponsePacket, error) {
	if err := validateCreateOrderReq(req); err != nil {
		return nil, err
	}

	account, err := user.AuthenticatedUser(r)
	if err != nil {
		return nil, err
	}

	paymentMethod := strings.ToLower(strings.TrimSpace(req.PaymentMethod))
	if paymentMethod == "" {
		paymentMethod = "cod"
	}
	switch paymentMethod {
	case "cod", "cash", "upi":
	default:
		return nil, errors.New("unsupported payment method")
	}

	orderItems, subtotal, err := priceOrder(r.Context(), req.Items)
	if err != nil {
		return nil, err
	}
	pin := req.ShippingDetails.PostalCode
	if pin == "" {
		pin = req.ShippingDetails.Zip
	}
	quote, err := localCheckoutQuote(orderItems, subtotal, req.ShippingDetails.State, pin)
	if err != nil {
		return nil, err
	}
	total := float64(quote.TotalPaise) / 100
	if math.Round(req.TotalAmount*100) != math.Round(total*100) {
		return nil, errors.New("product prices changed, refresh your cart before placing the order")
	}

	now := time.Now().UTC()
	shippingModel := ShippingDetailsPacketToModel(req.ShippingDetails)
	shippingModel.State = quote.State
	shippingModel.Email = strings.TrimSpace(shippingModel.Email)

	newOrder := Order{
		ID:                 uuid.NewString(),
		UserID:             account.ID,
		Email:              account.Email,
		ShippingDetails:    shippingModel,
		Items:              orderItems,
		TotalAmount:        total,
		TaxExclusive:       true,
		OrderStatus:        OrderStatusPending,
		Status:             OrderStatusPending,
		PaymentStatus:      PaymentStatusPending,
		PaymentMethod:      paymentMethod,
		Date:               now.Format(time.RFC3339),
		CreatedAt:          now.Format(time.RFC3339),
		Instructions:       strings.TrimSpace(req.Instructions),
		ConfirmationEmails: newConfirmationEmails(shippingModel.Email, now),
	}

	collection := getCollection()
	_, err = collection.InsertOne(r.Context(), newOrder)
	if err != nil {
		return nil, err
	}

	// The order is already committed. Keep it successful if archival is temporarily unavailable.
	// The mail worker and authenticated invoice downloads can retry the same order ID.
	invoiceCtx, cancelInvoice := context.WithTimeout(context.WithoutCancel(r.Context()), utils.DefaultTimeout)
	defer cancelInvoice()
	if _, err := issueInvoice(invoiceCtx, newOrder, time.Now); err != nil {
		log.Printf("archive invoice for order %s: %v", newOrder.ID, err)
	}

	orderPacket := OrderToPacket(newOrder)
	w.WriteHeader(http.StatusCreated)

	return &CreateOrderResponsePacket{
		Message: "Order placed successfully",
		OrderID: newOrder.ID,
		Order:   orderPacket,
		Success: true,
	}, nil
}

func UpdateOrder(_ http.ResponseWriter, r *http.Request, req UpdateOrderStatusRequestPacket) (utils.SuccessResponsePacket, error) {
	return updateOrderFromRequest(r, mux.Vars(r)["id"], req)
}

func PatchOrder(_ http.ResponseWriter, r *http.Request, req UpdateOrderStatusRequestPacket) (utils.SuccessResponsePacket, error) {
	return updateOrderFromRequest(r, req.OrderID, req)
}

func DeleteOrder(w http.ResponseWriter, r *http.Request) (utils.SuccessResponsePacket, error) {
	vars := mux.Vars(r)
	id := vars["id"]
	if err := validateOrderId(id); err != nil {
		return utils.SuccessResponsePacket{}, err
	}

	collection := getCollection()
	result, err := collection.DeleteOne(r.Context(), bson.M{"_id": id})
	if err != nil {
		return utils.SuccessResponsePacket{}, err
	}
	if result.DeletedCount == 0 {
		return utils.SuccessResponsePacket{}, errors.New("order not found")
	}

	return utils.SuccessResponsePacket{
		Message: "Order deleted successfully",
	}, nil
}

func orderAccessFilter(r *http.Request) (bson.M, error) {
	account, err := user.AuthenticatedUser(r)
	if err != nil {
		return nil, err
	}
	if account.IsAdmin() {
		return bson.M{}, nil
	}
	return bson.M{"userId": account.ID}, nil
}
