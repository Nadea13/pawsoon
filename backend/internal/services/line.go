package services

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"pawsoon/backend/internal/config"
	"pawsoon/backend/internal/models"
)

type LineService struct {
	cfg            config.Config
	client         *http.Client
	verifyEndpoint string
}

func NewLineService(cfg config.Config) *LineService {
	return &LineService{
		cfg:            cfg,
		client:         &http.Client{Timeout: 8 * time.Second},
		verifyEndpoint: "https://api.line.me/oauth2/v2.1/verify",
	}
}

// VerifyIDToken validates a LIFF/LINE Login ID token with LINE OAuth2 verify API and returns its subject (userId).
func (l *LineService) VerifyIDToken(ctx context.Context, idToken string) (string, error) {
	token := strings.TrimSpace(idToken)
	if token == "" {
		return "", fmt.Errorf("missing id token")
	}
	clientID := strings.TrimSpace(l.cfg.LineLoginChannelID)
	if clientID == "" {
		return "", fmt.Errorf("LINE_LOGIN_CHANNEL_ID not configured")
	}
	endpoint := l.verifyEndpoint
	if endpoint == "" {
		endpoint = "https://api.line.me/oauth2/v2.1/verify"
	}

	form := url.Values{}
	form.Set("id_token", token)
	form.Set("client_id", clientID)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := l.client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("line id token verification failed with status %d", resp.StatusCode)
	}

	var parsed struct {
		Sub string `json:"sub"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return "", err
	}
	sub := strings.TrimSpace(parsed.Sub)
	if sub == "" {
		return "", fmt.Errorf("verified line id token missing sub")
	}
	return sub, nil
}

func (l *LineService) VerifySignature(body []byte, signature string) bool {
	if l.cfg.LineChannelSecret == "" {
		return true
	}
	if signature == "" {
		return false
	}
	mac := hmac.New(sha256.New, []byte(l.cfg.LineChannelSecret))
	mac.Write(body)
	expected := base64.StdEncoding.EncodeToString(mac.Sum(nil))
	return hmac.Equal([]byte(expected), []byte(signature))
}

func (l *LineService) SendPushMessage(ctx context.Context, toUserID string, messages []any) error {
	if l.cfg.LineChannelAccessToken == "" || toUserID == "" {
		return nil
	}
	return l.postJSON(ctx, "https://api.line.me/v2/bot/message/push", map[string]any{
		"to":       toUserID,
		"messages": messages,
	})
}

func (l *LineService) SendReplyMessage(ctx context.Context, replyToken string, messages []any) error {
	if l.cfg.LineChannelAccessToken == "" || replyToken == "" {
		return nil
	}
	return l.postJSON(ctx, "https://api.line.me/v2/bot/message/reply", map[string]any{
		"replyToken": replyToken,
		"messages":   messages,
	})
}

func (l *LineService) postJSON(ctx context.Context, endpoint string, payload any) error {
	b, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(b))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+l.cfg.LineChannelAccessToken)

	resp, err := l.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return fmt.Errorf("line api status %d", resp.StatusCode)
	}
	return nil
}

func (l *LineService) SendBookingNotification(ctx context.Context, booking models.Booking, shop models.Shop, svc models.Service) {
	if booking.CustomerLineID != nil && strings.HasPrefix(*booking.CustomerLineID, "U") {
		_ = l.SendPushMessage(ctx, *booking.CustomerLineID, []any{l.BuildBookingSuccessFlex(booking, shop, svc)})
	}

	adminUserID := ""
	if shop.LineUserID != nil && *shop.LineUserID != "" {
		adminUserID = *shop.LineUserID
	} else if l.cfg.LineAdminUserID != "" {
		adminUserID = l.cfg.LineAdminUserID
	}
	if adminUserID != "" {
		_ = l.SendPushMessage(ctx, adminUserID, []any{l.BuildMerchantAlertFlex(booking, shop, svc)})
	}

	notifyToken := l.cfg.LineNotifyDefaultToken
	if shop.LineNotifyToken != nil && *shop.LineNotifyToken != "" {
		notifyToken = *shop.LineNotifyToken
	}
	if notifyToken != "" {
		shortID := strings.ToUpper(booking.ID)
		if len(shortID) > 8 {
			shortID = shortID[:8]
		}
		ref := "-"
		if booking.SlipTransRef != nil && *booking.SlipTransRef != "" {
			ref = *booking.SlipTransRef
		}
		msg := fmt.Sprintf("🎉 [PawSoon] มีคิวจองสัตว์เลี้ยงใหม่ & ยืนยันสลิปแล้ว!\n----------------------------------\n🏢 ร้าน: %s\n🔖 รหัสคิว: #%s\n🐾 บริการ: %s (%s)\n👤 เจ้าของ/น้อง: %s (%s)\n💰 มัดจำ: ฿%.0f บาท\n🏷️ Ref: %s\n----------------------------------\nดู Dashboard: %s/%s/dashboard",
			shop.Name, shortID, svc.Title, formatBookingDurationSummary(booking, svc), formatCustomerPetLabel(booking), booking.CustomerPhone, booking.DepositAmount, ref, strings.TrimRight(l.cfg.SiteURL, "/"), shop.Slug)

		form := url.Values{}
		form.Set("message", msg)
		if booking.SlipURL != nil && *booking.SlipURL != "" && strings.HasPrefix(*booking.SlipURL, "http") {
			form.Set("imageThumbnail", *booking.SlipURL)
			form.Set("imageFullsize", *booking.SlipURL)
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://notify-api.line.me/api/notify", strings.NewReader(form.Encode()))
		if err == nil {
			req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
			req.Header.Set("Authorization", "Bearer "+notifyToken)
			if resp, err := l.client.Do(req); err == nil {
				resp.Body.Close()
			}
		}
	}
}

func (l *LineService) BuildBookingSuccessFlex(booking models.Booking, shop models.Shop, svc models.Service) map[string]any {
	dateFormatted := FormatBangkokDate(booking.StartTime)
	timeFormatted := fmt.Sprintf("%s - %s น.", FormatBangkokTime(booking.StartTime), FormatBangkokTime(booking.EndTime))
	dateLabel := "วันที่"
	timeLabel := "เวลา"
	if booking.BookingType == "boarding" && booking.CheckInDate != nil && booking.CheckOutDate != nil {
		dateLabel = "เข้าพัก"
		dateFormatted = fmt.Sprintf("%s → %s", *booking.CheckInDate, *booking.CheckOutDate)
		timeLabel = "ระยะเวลา"
		if *booking.CheckInDate == *booking.CheckOutDate {
			timeFormatted = "ฝากรายวัน (Daycare)"
		} else {
			timeFormatted = fmt.Sprintf("%d คืน", booking.Nights)
		}
	}
	bookingURL := fmt.Sprintf("%s/%s/booking/%s", strings.TrimRight(l.cfg.SiteURL, "/"), shop.Slug, booking.ID)
	shortID := strings.ToUpper(booking.ID)
	if len(shortID) > 8 {
		shortID = shortID[:8]
	}

	return map[string]any{
		"type":    "flex",
		"altText": fmt.Sprintf("🎉 ยืนยันการจองคิวสำเร็จ: %s (%s)", svc.Title, dateFormatted),
		"contents": map[string]any{
			"type": "bubble",
			"size": "mega",
			"header": map[string]any{
				"type":            "box",
				"layout":          "vertical",
				"backgroundColor": "#0F172A",
				"paddingAll":      "20px",
				"contents": []any{
					map[string]any{"type": "text", "text": "PAWSOON PET PASS", "color": "#5EEAD4", "size": "xxs", "weight": "bold", "letterSpacing": "2px"},
					map[string]any{"type": "text", "text": "🎉 จองคิวสำเร็จแล้ว", "color": "#FFFFFF", "size": "xl", "weight": "bold", "margin": "md"},
					map[string]any{"type": "text", "text": shop.Name, "color": "#94A3B8", "size": "xs", "margin": "xs"},
				},
			},
			"body": map[string]any{
				"type":            "box",
				"layout":          "vertical",
				"backgroundColor": "#FFFFFF",
				"paddingAll":      "20px",
				"contents": []any{
					map[string]any{
						"type":   "box",
						"layout": "horizontal",
						"contents": []any{
							map[string]any{"type": "text", "text": "รหัสคิว:", "color": "#64748B", "size": "xs", "flex": 2},
							map[string]any{"type": "text", "text": "#" + shortID, "color": "#0F172A", "size": "xs", "weight": "bold", "align": "end", "flex": 4},
						},
					},
					map[string]any{"type": "separator", "margin": "md"},
					map[string]any{
						"type":    "box",
						"layout":  "vertical",
						"margin":  "md",
						"spacing": "sm",
						"contents": []any{
							flexRow("บริการ", svc.Title, "#0F172A", true),
							flexRow(dateLabel, dateFormatted, "#0F172A", false),
							flexRow(timeLabel, timeFormatted, "#4F46E5", true),
							flexRow("ผู้จอง", formatCustomerPetLabel(booking), "#0F172A", false),
							map[string]any{
								"type":   "box",
								"layout": "horizontal",
								"contents": []any{
									map[string]any{"type": "text", "text": "มัดจำแล้ว", "color": "#10B981", "size": "sm", "weight": "bold", "flex": 2},
									map[string]any{"type": "text", "text": fmt.Sprintf("฿%.0f บาท", booking.DepositAmount), "color": "#10B981", "size": "sm", "weight": "bold", "align": "end", "flex": 4},
								},
							},
						},
					},
				},
			},
			"footer": map[string]any{
				"type":            "box",
				"layout":          "vertical",
				"backgroundColor": "#F8FAFC",
				"paddingAll":      "16px",
				"contents": []any{
					map[string]any{
						"type":   "button",
						"style":  "primary",
						"color":  "#4F46E5",
						"height": "sm",
						"action": map[string]any{"type": "uri", "label": "ดูบัตรคิว / ใบเสร็จ", "uri": bookingURL},
					},
				},
			},
		},
	}
}

func (l *LineService) BuildMerchantAlertFlex(booking models.Booking, shop models.Shop, svc models.Service) map[string]any {
	dateFormatted := FormatBangkokDateTime(booking.StartTime) + " น."
	dashboardURL := fmt.Sprintf("%s/%s/dashboard", strings.TrimRight(l.cfg.SiteURL, "/"), shop.Slug)
	ref := "-"
	if booking.SlipTransRef != nil && *booking.SlipTransRef != "" {
		ref = *booking.SlipTransRef
	}

	return map[string]any{
		"type":    "flex",
		"altText": fmt.Sprintf("🔔 มีคิวใหม่: %s (%s)", svc.Title, booking.CustomerName),
		"contents": map[string]any{
			"type": "bubble",
			"size": "mega",
			"header": map[string]any{
				"type":            "box",
				"layout":          "vertical",
				"backgroundColor": "#1E1B4B",
				"paddingAll":      "20px",
				"contents": []any{
					map[string]any{"type": "text", "text": "PAWSOON SHOP ALERT", "color": "#FDBA74", "size": "xxs", "weight": "bold", "letterSpacing": "2px"},
					map[string]any{"type": "text", "text": "✨ มีคิวใหม่ (ตรวจสลิปแล้ว)", "color": "#FFFFFF", "size": "lg", "weight": "bold", "margin": "sm"},
				},
			},
			"body": map[string]any{
				"type":            "box",
				"layout":          "vertical",
				"backgroundColor": "#FFFFFF",
				"paddingAll":      "20px",
				"spacing":         "sm",
				"contents": []any{
					map[string]any{"type": "text", "text": svc.Title, "color": "#0F172A", "size": "md", "weight": "bold"},
					map[string]any{"type": "text", "text": fmt.Sprintf("📅 %s (%s)", dateFormatted, formatBookingDurationSummary(booking, svc)), "color": "#4F46E5", "size": "xs", "weight": "bold"},
					map[string]any{"type": "separator", "margin": "md"},
					map[string]any{
						"type":    "box",
						"layout":  "vertical",
						"margin":  "md",
						"spacing": "xs",
						"contents": []any{
							map[string]any{"type": "text", "text": fmt.Sprintf("👤 ลูกค้า: %s (%s)", formatCustomerPetLabel(booking), booking.CustomerPhone), "color": "#334155", "size": "xs"},
							map[string]any{"type": "text", "text": fmt.Sprintf("💰 ยอดมัดจำ: ฿%.0f บาท", booking.DepositAmount), "color": "#10B981", "size": "xs", "weight": "bold"},
							map[string]any{"type": "text", "text": fmt.Sprintf("🏷️ Ref: %s", ref), "color": "#64748B", "size": "xxs"},
						},
					},
				},
			},
			"footer": map[string]any{
				"type":            "box",
				"layout":          "horizontal",
				"backgroundColor": "#F8FAFC",
				"paddingAll":      "14px",
				"spacing":         "sm",
				"contents": []any{
					map[string]any{"type": "button", "style": "primary", "color": "#0F172A", "height": "sm", "action": map[string]any{"type": "uri", "label": "เปิด Dashboard", "uri": dashboardURL}},
					map[string]any{"type": "button", "style": "secondary", "height": "sm", "action": map[string]any{"type": "uri", "label": "โทรหาลูกค้า", "uri": "tel:" + booking.CustomerPhone}},
				},
			},
		},
	}
}

func (l *LineService) BuildShopMenuFlex(shop models.Shop, services []models.Service) map[string]any {
	bookURL := fmt.Sprintf("%s/%s/book", strings.TrimRight(l.cfg.SiteURL, "/"), shop.Slug)
	if l.cfg.LineLiffID != "" {
		bookURL = "https://liff.line.me/" + l.cfg.LineLiffID
	}

	openShort := shop.OpenTime
	if len(openShort) >= 5 {
		openShort = openShort[:5]
	}
	closeShort := shop.CloseTime
	if len(closeShort) >= 5 {
		closeShort = closeShort[:5]
	}

	svcRows := make([]any, 0, 3)
	for i, svc := range services {
		if i >= 3 {
			break
		}
		svcRows = append(svcRows, map[string]any{
			"type":   "box",
			"layout": "horizontal",
			"contents": []any{
				map[string]any{"type": "text", "text": "✂️ " + svc.Title, "color": "#1E293B", "size": "xs", "weight": "bold", "flex": 4},
				map[string]any{"type": "text", "text": fmt.Sprintf("฿%.0f", svc.Price), "color": "#4F46E5", "size": "xs", "align": "end", "flex": 2},
			},
		})
	}

	return map[string]any{
		"type":    "flex",
		"altText": fmt.Sprintf("ยินดีต้อนรับสู่ %s - จองคิวออนไลน์ 24 ชม.", shop.Name),
		"contents": map[string]any{
			"type": "bubble",
			"size": "mega",
			"header": map[string]any{
				"type":            "box",
				"layout":          "vertical",
				"backgroundColor": "#0F172A",
				"paddingAll":      "20px",
				"contents": []any{
					map[string]any{"type": "text", "text": "ONLINE BOOKING", "color": "#38BDF8", "size": "xxs", "weight": "bold", "letterSpacing": "2px"},
					map[string]any{"type": "text", "text": shop.Name, "color": "#FFFFFF", "size": "xl", "weight": "bold", "margin": "xs"},
					map[string]any{"type": "text", "text": fmt.Sprintf("เปิดบริการ %s - %s น.", openShort, closeShort), "color": "#94A3B8", "size": "xs", "margin": "xs"},
				},
			},
			"body": map[string]any{
				"type":            "box",
				"layout":          "vertical",
				"backgroundColor": "#FFFFFF",
				"paddingAll":      "20px",
				"contents": []any{
					map[string]any{"type": "text", "text": "เลือกบริการที่ต้องการและจองรอบเวลาได้ทันทีใน 3 คลิก พร้อมตรวจสลิปอัตโนมัติ", "color": "#475569", "size": "xs", "wrap": true},
					map[string]any{"type": "separator", "margin": "lg"},
					map[string]any{"type": "box", "layout": "vertical", "margin": "md", "spacing": "sm", "contents": svcRows},
				},
			},
			"footer": map[string]any{
				"type":            "box",
				"layout":          "vertical",
				"backgroundColor": "#F8FAFC",
				"paddingAll":      "16px",
				"contents": []any{
					map[string]any{"type": "button", "style": "primary", "color": "#4F46E5", "height": "md", "action": map[string]any{"type": "uri", "label": "📅 จองคิวออนไลน์ทันที", "uri": bookURL}},
				},
			},
		},
	}
}

func flexRow(label, value, valueColor string, bold bool) map[string]any {
	valObj := map[string]any{
		"type":  "text",
		"text":  value,
		"color": valueColor,
		"size":  "xs",
		"align": "end",
		"flex":  4,
		"wrap":  true,
	}
	if bold {
		valObj["weight"] = "bold"
	}
	return map[string]any{
		"type":   "box",
		"layout": "horizontal",
		"contents": []any{
			map[string]any{"type": "text", "text": label, "color": "#64748B", "size": "xs", "flex": 2},
			valObj,
		},
	}
}

func formatBookingDurationSummary(b models.Booking, svc models.Service) string {
	if b.BookingType == "boarding" && b.CheckInDate != nil && b.CheckOutDate != nil {
		if *b.CheckInDate == *b.CheckOutDate {
			return fmt.Sprintf("Daycare %s", *b.CheckInDate)
		}
		return fmt.Sprintf("%s → %s (%d คืน)", *b.CheckInDate, *b.CheckOutDate, b.Nights)
	}
	return fmt.Sprintf("%d นาที", svc.DurationMin)
}

func formatCustomerPetLabel(b models.Booking) string {
	if len(b.Pets) > 1 {
		names := make([]string, 0, len(b.Pets))
		for _, p := range b.Pets {
			if n := strings.TrimSpace(p.Name); n != "" {
				names = append(names, n)
			}
		}
		if len(names) > 0 {
			return fmt.Sprintf("%s (%d ตัว: %s)", b.CustomerName, len(b.Pets), strings.Join(names, ", "))
		}
		return fmt.Sprintf("%s (%d ตัว)", b.CustomerName, len(b.Pets))
	}
	if b.PetName != nil && strings.TrimSpace(*b.PetName) != "" {
		return fmt.Sprintf("%s (น้อง%s)", b.CustomerName, strings.TrimSpace(*b.PetName))
	}
	return b.CustomerName
}

func (l *LineService) SendLowBalanceAlert(ctx context.Context, shop models.Shop, remaining int) {
	if shop.LineUserID == nil || !strings.HasPrefix(*shop.LineUserID, "U") {
		return
	}
	billingURL := fmt.Sprintf("%s/%s/settings?tab=billing", strings.TrimRight(l.cfg.SiteURL, "/"), shop.Slug)
	flex := map[string]any{
		"type":    "flex",
		"altText": fmt.Sprintf("สิทธิ์ตรวจสลิปออโต้ของ %s เหลือ %d คิว", shop.Name, remaining),
		"contents": map[string]any{
			"type": "bubble",
			"body": map[string]any{
				"type":    "box",
				"layout":  "vertical",
				"spacing": "sm",
				"contents": []any{
					map[string]any{"type": "text", "text": "PAWSOON ALERT", "color": "#C2410C", "size": "xxs", "weight": "bold"},
					map[string]any{"type": "text", "text": fmt.Sprintf("โควตาตรวจสลิปออโต้เหลือ %d คิว", remaining), "size": "md", "weight": "bold", "wrap": true},
					map[string]any{"type": "text", "text": "เมื่อหมดลูกค้ายังจองต่อได้ตามปกติ (สลับเป็นกดตรวจมือ) เติมเครดิตไม่มีวันหมดอายุเริ่ม ฿99 เพื่อเปิดตรวจออโต้ต่อได้ทันที", "size": "xs", "color": "#57534E", "wrap": true},
				},
			},
			"footer": map[string]any{
				"type":   "box",
				"layout": "vertical",
				"contents": []any{
					map[string]any{
						"type":   "button",
						"style":  "primary",
						"color":  "#C2410C",
						"height": "sm",
						"action": map[string]any{"type": "uri", "label": "เติมเครดิต ฿99 (10 วินาที)", "uri": billingURL},
					},
				},
			},
		},
	}
	_ = l.SendPushMessage(ctx, *shop.LineUserID, []any{flex})
}
