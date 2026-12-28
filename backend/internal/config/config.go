package config

import (
	"os"
	"strings"
)

type Config struct {
	Port                      string
	Env                       string
	FrontendURL               string
	SiteURL                   string
	DatabaseURL               string
	DatabaseDirectURL         string
	JWTSecret                 string
	CookieDomain              string
	CookieSameSite            string
	CookieSecure              bool
	R2AccountID               string
	R2AccessKeyID             string
	R2SecretAccessKey         string
	R2BucketName              string
	R2PublicURL               string
	TurnstileSecretKey        string
	SlipOKAPIKey              string
	SlipOKBranchID            string
	LineChannelAccessToken    string
	LineChannelSecret         string
	LineLoginChannelID        string
	LineLiffID                string
	LineAdminUserID           string
	LineNotifyDefaultToken    string
	PlatformPromptPayID       string
	PlatformPromptPayName     string
	StripeSecretKey           string
	StripeWebhookSecret       string
	AxiomToken                string
	AxiomDataset              string
}

func Load() Config {
	env := getEnv("ENV", getEnv("NODE_ENV", "development"))
	isProd := strings.EqualFold(env, "production")

	dbURL := os.Getenv("DATABASE_URL")
	directURL := getEnv("DATABASE_DIRECT_URL", dbURL)

	cookieSecure := isProd
	if v := os.Getenv("COOKIE_SECURE"); v != "" {
		cookieSecure = strings.EqualFold(v, "true") || v == "1"
	}

	defaultSameSite := "lax"
	if isProd {
		defaultSameSite = "none"
	}

	frontendURL := getEnv("FRONTEND_URL", getEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000"))

	return Config{
		Port:                   getEnv("PORT", "8080"),
		Env:                    env,
		FrontendURL:            frontendURL,
		SiteURL:                getEnv("SITE_URL", frontendURL),
		DatabaseURL:            dbURL,
		DatabaseDirectURL:      directURL,
		JWTSecret:              getEnv("JWT_SECRET", "qflow-dev-secret-change-in-production-32chars"),
		CookieDomain:           os.Getenv("COOKIE_DOMAIN"),
		CookieSameSite:         strings.ToLower(getEnv("COOKIE_SAMESITE", defaultSameSite)),
		CookieSecure:           cookieSecure,
		R2AccountID:            os.Getenv("CLOUDFLARE_R2_ACCOUNT_ID"),
		R2AccessKeyID:          os.Getenv("CLOUDFLARE_R2_ACCESS_KEY_ID"),
		R2SecretAccessKey:      os.Getenv("CLOUDFLARE_R2_SECRET_ACCESS_KEY"),
		R2BucketName:           getEnv("CLOUDFLARE_R2_BUCKET_NAME", "qflow-slips"),
		R2PublicURL:            os.Getenv("CLOUDFLARE_R2_PUBLIC_URL"),
		TurnstileSecretKey:     os.Getenv("CLOUDFLARE_TURNSTILE_SECRET_KEY"),
		SlipOKAPIKey:           os.Getenv("SLIPOK_API_KEY"),
		SlipOKBranchID:         strings.TrimPrefix(strings.TrimSpace(os.Getenv("SLIPOK_BRANCH_ID")), "#"),
		LineChannelAccessToken: os.Getenv("LINE_CHANNEL_ACCESS_TOKEN"),
		LineChannelSecret:      os.Getenv("LINE_CHANNEL_SECRET"),
		LineLoginChannelID:     os.Getenv("LINE_LOGIN_CHANNEL_ID"),
		LineLiffID:             getEnv("LINE_LIFF_ID", os.Getenv("NEXT_PUBLIC_LINE_LIFF_ID")),
		LineAdminUserID:        os.Getenv("LINE_ADMIN_USER_ID"),
		LineNotifyDefaultToken: os.Getenv("LINE_NOTIFY_DEFAULT_TOKEN"),
		PlatformPromptPayID:    os.Getenv("PLATFORM_PROMPTPAY_ID"),
		PlatformPromptPayName:  getEnv("PLATFORM_PROMPTPAY_NAME", "PawSoon Platform"),
		StripeSecretKey:        os.Getenv("STRIPE_SECRET_KEY"),
		StripeWebhookSecret:    os.Getenv("STRIPE_WEBHOOK_SECRET"),
		AxiomToken:             os.Getenv("AXIOM_TOKEN"),
		AxiomDataset:           getEnv("AXIOM_DATASET", "qflow-logs"),
	}
}

func getEnv(key, fallback string) string {
	if val := strings.TrimSpace(os.Getenv(key)); val != "" {
		return val
	}
	return fallback
}
