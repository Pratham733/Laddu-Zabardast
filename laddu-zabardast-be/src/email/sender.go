package email

import (
	"context"
	"fmt"
	"os"
	"strings"
)

type Sender interface {
	Domain() string
	Send(ctx context.Context, to, messageID, subject, body string, attachments ...Attachment) error
}

func (s *SMTP) Domain() string { return s.SenderDomain }

func LoadSender() (Sender, error) {
	switch strings.ToLower(strings.TrimSpace(os.Getenv("EMAIL_PROVIDER"))) {
	case "", "smtp":
		s, err := LoadSMTP()
		if s == nil || err != nil {
			return nil, err
		}
		return s, nil
	case "resend":
		return loadResend()
	default:
		return nil, fmt.Errorf("EMAIL_PROVIDER must be smtp or resend")
	}
}
