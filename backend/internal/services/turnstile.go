package services

import (
	"context"
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type TurnstileResult struct {
	Success bool
	Error   string
}

func VerifyTurnstile(ctx context.Context, secretKey, token, remoteIP string) TurnstileResult {
	secret := strings.TrimSpace(secretKey)
	if secret == "" {
		return TurnstileResult{Success: true}
	}
	if strings.TrimSpace(token) == "" {
		return TurnstileResult{Success: false, Error: "กรุณายืนยันความปลอดภัยผ่าน Cloudflare Turnstile ก่อนดำเนินการ"}
	}
	if secret == "1x0000000000000000000000000000000AA" {
		return TurnstileResult{Success: true}
	}

	form := url.Values{}
	form.Set("secret", secret)
	form.Set("response", token)
	if remoteIP != "" {
		form.Set("remoteip", remoteIP)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://challenges.cloudflare.com/turnstile/v0/siteverify", strings.NewReader(form.Encode()))
	if err != nil {
		return TurnstileResult{Success: false, Error: "เกิดข้อผิดพลาดในการเชื่อมต่อกับ Cloudflare Turnstile"}
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	client := &http.Client{Timeout: 8 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return TurnstileResult{Success: false, Error: "เกิดข้อผิดพลาดในการเชื่อมต่อกับ Cloudflare Turnstile"}
	}
	defer resp.Body.Close()

	var body struct {
		Success bool `json:"success"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil || !body.Success {
		return TurnstileResult{Success: false, Error: "การตรวจสอบความปลอดภัย Cloudflare Turnstile ไม่ผ่าน กรุณาลองใหม่อีกครั้ง"}
	}

	return TurnstileResult{Success: true}
}
