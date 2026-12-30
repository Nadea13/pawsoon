package services

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"pawsoon/backend/internal/config"
)

func TestVerifyIDToken(t *testing.T) {
	t.Run("valid token returns sub", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if err := r.ParseForm(); err != nil {
				t.Fatalf("parse form: %v", err)
			}
			if r.FormValue("id_token") != "tok-123" || r.FormValue("client_id") != "20000001" {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"sub":"Ureal_line_user_1"}`))
		}))
		defer srv.Close()

		svc := NewLineService(config.Config{LineLoginChannelID: "20000001"})
		svc.verifyEndpoint = srv.URL

		sub, err := svc.VerifyIDToken(context.Background(), "tok-123")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if sub != "Ureal_line_user_1" {
			t.Fatalf("got sub %q, want %q", sub, "Ureal_line_user_1")
		}
	})

	t.Run("invalid token returns error", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusBadRequest)
		}))
		defer srv.Close()

		svc := NewLineService(config.Config{LineLoginChannelID: "20000001"})
		svc.verifyEndpoint = srv.URL

		if _, err := svc.VerifyIDToken(context.Background(), "bad-tok"); err == nil {
			t.Fatalf("expected error for 400 response")
		}
	})

	t.Run("missing channel id returns error", func(t *testing.T) {
		svc := NewLineService(config.Config{})
		if _, err := svc.VerifyIDToken(context.Background(), "tok-123"); err == nil {
			t.Fatalf("expected error when LINE_LOGIN_CHANNEL_ID is empty")
		}
	})

	t.Run("empty token returns error", func(t *testing.T) {
		svc := NewLineService(config.Config{LineLoginChannelID: "20000001"})
		if _, err := svc.VerifyIDToken(context.Background(), "   "); err == nil {
			t.Fatalf("expected error for empty token")
		}
	})
}
