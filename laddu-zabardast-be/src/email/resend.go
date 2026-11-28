package email

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

type resendSender struct {
	from, key, replyTo string
	client             *http.Client
}

func loadResend() (Sender, error) {
	from := strings.TrimSpace(os.Getenv("ORDER_EMAIL_FROM"))
	key := strings.TrimSpace(os.Getenv("RESEND_API_KEY"))
	replyTo := strings.TrimSpace(os.Getenv("ORDER_EMAIL_REPLY_TO"))
	if !IsMailbox(from) || key == "" {
		return nil, errors.New("Resend requires RESEND_API_KEY and a valid ORDER_EMAIL_FROM on a verified domain")
	}
	if replyTo != "" && !IsMailbox(replyTo) {
		return nil, errors.New("ORDER_EMAIL_REPLY_TO must be a valid email address")
	}
	return &resendSender{
		from: from, key: key, replyTo: replyTo,
		client: &http.Client{Timeout: 15 * time.Second, CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
			return http.ErrUseLastResponse
		}},
	}, nil
}

func (s *resendSender) Domain() string {
	return s.from[strings.LastIndex(s.from, "@")+1:]
}

func (s *resendSender) Send(ctx context.Context, to, messageID, subject, body string, attachments ...Attachment) error {
	if !IsMailbox(to) {
		return errors.New("invalid email recipient")
	}
	type file struct {
		Filename    string `json:"filename"`
		Content     []byte `json:"content"`
		ContentType string `json:"content_type,omitempty"`
	}
	payload := struct {
		From        string   `json:"from"`
		To          []string `json:"to"`
		Subject     string   `json:"subject"`
		Text        string   `json:"text"`
		ReplyTo     string   `json:"reply_to,omitempty"`
		Attachments []file   `json:"attachments,omitempty"`
	}{From: s.from, To: []string{to}, Subject: subject, Text: body, ReplyTo: s.replyTo}
	for _, item := range attachments {
		payload.Attachments = append(payload.Attachments, file{Filename: item.Filename, Content: item.Data, ContentType: item.ContentType})
	}
	data, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api.resend.com/emails", bytes.NewReader(data))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+s.key)
	req.Header.Set("Idempotency-Key", messageID)
	res, err := s.client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode/100 != 2 {
		return fmt.Errorf("Resend returned HTTP %d", res.StatusCode)
	}
	var accepted struct {
		ID string `json:"id"`
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, 65536)).Decode(&accepted); err != nil || accepted.ID == "" {
		return errors.New("Resend did not return a message ID")
	}
	return nil
}
