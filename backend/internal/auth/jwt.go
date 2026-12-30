package auth

import (
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	"pawsoon/backend/internal/config"
)

const sessionTTL = 30 * 24 * time.Hour

type Claims struct {
	Slug string `json:"slug"`
	jwt.RegisteredClaims
}

func CookieName(slug string) string {
	return fmt.Sprintf("pawsoon_auth_%s", slug)
}

func IssueSessionToken(slug, secret string) (string, error) {
	now := time.Now().UTC()
	claims := Claims{
		Slug: slug,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   slug,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(sessionTTL)),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(secret))
}

func VerifySessionToken(tokenStr, expectedSlug, secret string) error {
	if tokenStr == "" {
		return errors.New("missing token")
	}
	parsed, err := jwt.ParseWithClaims(tokenStr, &Claims{}, func(t *jwt.Token) (interface{}, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", t.Header["alg"])
		}
		return []byte(secret), nil
	})
	if err != nil || !parsed.Valid {
		return errors.New("invalid session token")
	}
	claims, ok := parsed.Claims.(*Claims)
	if !ok || claims.Slug != expectedSlug {
		return errors.New("token slug mismatch")
	}
	return nil
}

func SetSessionCookie(w http.ResponseWriter, cfg config.Config, slug string) error {
	token, err := IssueSessionToken(slug, cfg.JWTSecret)
	if err != nil {
		return err
	}

	http.SetCookie(w, &http.Cookie{
		Name:     CookieName(slug),
		Value:    token,
		Path:     "/",
		Domain:   cfg.CookieDomain,
		MaxAge:   int(sessionTTL.Seconds()),
		HttpOnly: true,
		Secure:   cfg.CookieSecure,
		SameSite: parseSameSite(cfg.CookieSameSite),
	})
	return nil
}

func ClearSessionCookie(w http.ResponseWriter, cfg config.Config, slug string) {
	http.SetCookie(w, &http.Cookie{
		Name:     CookieName(slug),
		Value:    "",
		Path:     "/",
		Domain:   cfg.CookieDomain,
		MaxAge:   -1,
		Expires:  time.Unix(0, 0),
		HttpOnly: true,
		Secure:   cfg.CookieSecure,
		SameSite: parseSameSite(cfg.CookieSameSite),
	})
}

func IsAuthenticated(r *http.Request, slug, secret string) bool {
	c, err := r.Cookie(CookieName(slug))
	if err != nil {
		return false
	}
	return VerifySessionToken(c.Value, slug, secret) == nil
}

func VerifyPIN(inputPIN, storedPIN string) bool {
	pin := strings.TrimSpace(inputPIN)
	if pin == "" {
		return false
	}
	stored := strings.TrimSpace(storedPIN)
	if stored == "" {
		stored = "1234"
	}
	if strings.HasPrefix(stored, "$2a$") || strings.HasPrefix(stored, "$2b$") || strings.HasPrefix(stored, "$2y$") {
		return bcrypt.CompareHashAndPassword([]byte(stored), []byte(pin)) == nil
	}
	return pin == stored
}

func HashPIN(pin string) (string, error) {
	b, err := bcrypt.GenerateFromPassword([]byte(strings.TrimSpace(pin)), bcrypt.DefaultCost)
	if err != nil {
		return "", err
	}
	return string(b), nil
}

func parseSameSite(val string) http.SameSite {
	switch strings.ToLower(val) {
	case "none":
		return http.SameSiteNoneMode
	case "strict":
		return http.SameSiteStrictMode
	default:
		return http.SameSiteLaxMode
	}
}
