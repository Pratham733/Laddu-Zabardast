package storefront

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf16"

	"github.com/Pratham733/laddu-zabardast-be/src/email"
)

var (
	enquiryID    = regexp.MustCompile(`^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$`)
	enquiryPhone = regexp.MustCompile(`^\+?[0-9(). \t-]{7,24}$`)
	nondigit     = regexp.MustCompile(`[^0-9]`)
	enquiryLimit struct {
		sync.Mutex
		hour     int64
		attempts map[string]int
	}
)

func submitEnquiry(w http.ResponseWriter, r *http.Request) {
	var contact struct {
		Name, Email, Phone, Message, RequestID string
	}
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 32_000))
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		http.Error(w, "Request body is too large", http.StatusRequestEntityTooLarge)
		return
	}
	if err != nil || json.Unmarshal(data, &contact) != nil {
		http.Error(w, "Invalid request body", http.StatusBadRequest)
		return
	}
	contact.Name = strings.TrimSpace(contact.Name)
	contact.Email = strings.TrimSpace(contact.Email)
	contact.Phone = strings.TrimSpace(contact.Phone)
	contact.Message = strings.TrimSpace(contact.Message)
	contact.RequestID = strings.ToLower(strings.TrimSpace(contact.RequestID))
	phoneDigits := len(nondigit.ReplaceAllString(contact.Phone, ""))
	_, domain, _ := strings.Cut(contact.Email, "@")
	switch {
	case !enquiryID.MatchString(contact.RequestID):
		http.Error(w, "Invalid enquiry request", http.StatusBadRequest)
	case contact.Name == "" || len(utf16.Encode([]rune(contact.Name))) > 100 || strings.ContainsAny(contact.Name, "\r\n"):
		http.Error(w, "Enter your name", http.StatusBadRequest)
	case len(contact.Email) > 254 || !email.IsMailbox(contact.Email) || !strings.Contains(domain, "."):
		http.Error(w, "Enter a valid email address", http.StatusBadRequest)
	case !enquiryPhone.MatchString(contact.Phone) || phoneDigits < 7 || phoneDigits > 15:
		http.Error(w, "Enter a valid phone number", http.StatusBadRequest)
	case contact.Message == "" || len(utf16.Encode([]rune(contact.Message))) > 3000:
		http.Error(w, "Enter a message of up to 3,000 characters", http.StatusBadRequest)
	default:
		client, _, _ := net.SplitHostPort(r.RemoteAddr)
		if !allowEnquiry(client) {
			http.Error(w, "Too many enquiries. Try again later or email us directly.", http.StatusTooManyRequests)
			return
		}
		sender, err := email.LoadSender()
		if err == nil && sender != nil {
			body := fmt.Sprintf("Name: %s\nEmail: %s\nPhone: %s\n\nMessage\n%s", contact.Name, contact.Email, contact.Phone, contact.Message)
			key := fmt.Sprintf("<storefront-enquiry-%x@%s>", sha256.Sum256([]byte(contact.RequestID+body)), sender.Domain())
			ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
			defer cancel()
			if sender.Send(ctx, "snaptechnotrade@gmail.com", key, "Laddu Zabardast enquiry", body) == nil {
				w.Header().Set("Content-Type", "application/json")
				_, _ = io.WriteString(w, `{"sent":true}`)
				return
			}
		}
		http.Error(w, "Could not send your enquiry. Try again or email us directly.", http.StatusServiceUnavailable)
	}
}

func allowEnquiry(client string) bool {
	enquiryLimit.Lock()
	defer enquiryLimit.Unlock()
	hour := time.Now().Unix() / 3600
	if enquiryLimit.hour != hour {
		enquiryLimit.hour = hour
		enquiryLimit.attempts = make(map[string]int)
	}
	if enquiryLimit.attempts[client] >= 5 {
		return false
	}
	enquiryLimit.attempts[client]++
	return true
}
