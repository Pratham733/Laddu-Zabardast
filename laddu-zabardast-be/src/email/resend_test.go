package email

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"
)

type testTransport func(*http.Request) (*http.Response, error)

func (f testTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestResendDelivery(t *testing.T) {
	t.Setenv("EMAIL_PROVIDER", "resend")
	t.Setenv("RESEND_API_KEY", "unit-test")
	t.Setenv("ORDER_EMAIL_FROM", "orders@example.test")
	t.Setenv("ORDER_EMAIL_REPLY_TO", "reply@example.test")
	sender, err := LoadSender()
	if err != nil || sender.Domain() != "example.test" {
		t.Fatalf("load sender: %v", err)
	}
	s := sender.(*resendSender)
	for _, withInvoice := range []bool{false, true} {
		s.client.Transport = testTransport(func(r *http.Request) (*http.Response, error) {
			if r.URL.String() != "https://api.resend.com/emails" || r.Method != "POST" || r.Header.Get("Authorization") != "Bearer unit-test" || r.Header.Get("Idempotency-Key") != "notice-id" {
				t.Fatal("incorrect API request")
			}
			var payload struct {
				From, Subject, Text string
				To                  []string
				ReplyTo             string `json:"reply_to"`
				Attachments         []struct {
					Filename string
					Content  []byte
				}
			}
			if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
				t.Fatal(err)
			}
			if payload.From != "orders@example.test" || len(payload.To) != 1 || payload.To[0] != "buyer@example.test" || payload.Subject != "Subject" || payload.Text != "Body" || payload.ReplyTo != "reply@example.test" {
				t.Fatal("incorrect message envelope or body")
			}
			if withInvoice {
				if len(payload.Attachments) != 1 || payload.Attachments[0].Filename != "invoice.pdf" || string(payload.Attachments[0].Content) != "%PDF-test" {
					t.Fatal("incorrect PDF attachment")
				}
			} else if len(payload.Attachments) > 0 {
				t.Fatal("unexpected attachment")
			}
			return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(`{"id":"accepted"}`))}, nil
		})
		var files []Attachment
		if withInvoice {
			files = append(files, Attachment{Filename: "invoice.pdf", ContentType: "application/pdf", Data: []byte("%PDF-test")})
		}
		if err := sender.Send(context.Background(), "buyer@example.test", "notice-id", "Subject", "Body", files...); err != nil {
			t.Fatal(err)
		}
	}
	s.client.Transport = testTransport(func(*http.Request) (*http.Response, error) {
		return &http.Response{StatusCode: 429, Body: http.NoBody}, nil
	})
	if err := sender.Send(context.Background(), "buyer@example.test", "notice-id", "Subject", "Body"); err == nil {
		t.Fatal("rate-limited message marked as accepted")
	}
	t.Setenv("RESEND_API_KEY", "")
	if _, err := LoadSender(); err == nil {
		t.Fatal("empty Resend key accepted")
	}
}
