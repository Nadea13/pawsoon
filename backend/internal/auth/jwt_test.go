package auth

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"pawsoon/backend/internal/config"
)

func TestSessionTokenRoundTrip(t *testing.T) {
	secret := "test-secret-key-at-least-32-chars"
	token, err := IssueSessionToken("glam-studio", secret)
	if err != nil {
		t.Fatalf("IssueSessionToken failed: %v", err)
	}

	if err := VerifySessionToken(token, "glam-studio", secret); err != nil {
		t.Fatalf("VerifySessionToken failed for valid slug: %v", err)
	}

	if err := VerifySessionToken(token, "other-shop", secret); err == nil {
		t.Fatal("expected slug mismatch error")
	}

	if err := VerifySessionToken(token, "glam-studio", "wrong-secret"); err == nil {
		t.Fatal("expected signature verification error")
	}
}

func TestVerifyPINAndHash(t *testing.T) {
	if !VerifyPIN("1234", "") {
		t.Fatal("expected default PIN 1234 to succeed when stored is empty")
	}
	if VerifyPIN("9999", "1234") {
		t.Fatal("expected wrong PIN to fail")
	}

	hashed, err := HashPIN("5678")
	if err != nil {
		t.Fatalf("HashPIN failed: %v", err)
	}
	if !VerifyPIN("5678", hashed) {
		t.Fatal("expected hashed PIN verification to pass")
	}
	if VerifyPIN("1234", hashed) {
		t.Fatal("expected wrong PIN against hash to fail")
	}
}

func TestCookieSetAndAuthCheck(t *testing.T) {
	cfg := config.Config{
		JWTSecret:      "test-secret-key-at-least-32-chars",
		CookieSameSite: "lax",
		CookieSecure:   false,
	}
	rr := httptest.NewRecorder()
	if err := SetSessionCookie(rr, cfg, "my-shop"); err != nil {
		t.Fatalf("SetSessionCookie failed: %v", err)
	}

	res := rr.Result()
	defer res.Body.Close()
	cookies := res.Cookies()
	if len(cookies) != 1 {
		t.Fatalf("expected 1 cookie, got %d", len(cookies))
	}

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.AddCookie(cookies[0])

	if !IsAuthenticated(req, "my-shop", cfg.JWTSecret) {
		t.Fatal("expected request with valid cookie to be authenticated")
	}
	if IsAuthenticated(req, "other-shop", cfg.JWTSecret) {
		t.Fatal("expected request for another slug to be unauthenticated")
	}
}
