package handlers

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"strings"
)

func (s *Server) LineWebhookHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status": "PawSoon LINE Webhook Gateway is Active",
		"endpoints": map[string]string{
			"liff":    "https://liff.line.me/{LIFF_ID}",
			"webhook": "/api/v1/webhooks/line",
		},
	})
}

func (s *Server) LineWebhook(w http.ResponseWriter, r *http.Request) {
	rawBody, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		writeJSON(w, http.StatusOK, map[string]any{"success": true})
		return
	}

	if !s.Line.VerifySignature(rawBody, r.Header.Get("x-line-signature")) {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"error": "Invalid LINE signature"})
		return
	}

	var payload struct {
		Events []struct {
			Type       string `json:"type"`
			ReplyToken string `json:"replyToken"`
			Source     struct {
				UserID string `json:"userId"`
			} `json:"source"`
			Message struct {
				Type string `json:"type"`
				Text string `json:"text"`
			} `json:"message"`
		} `json:"events"`
	}
	if err := json.Unmarshal(rawBody, &payload); err != nil {
		slog.Error("LINE webhook JSON parse failed", "error", err)
		writeJSON(w, http.StatusOK, map[string]any{"success": true})
		return
	}

	shop, shopErr := s.Repo.GetLatestShop(r.Context())
	var svcs []any
	if shopErr == nil {
		svcList, _ := s.Repo.ListServicesByShop(r.Context(), shop.ID, true)
		if len(svcList) > 3 {
			svcList = svcList[:3]
		}
		for _, item := range svcList {
			svcs = append(svcs, item)
		}
	}

	svcModels, _ := s.Repo.ListServicesByShop(r.Context(), shop.ID, true)
	if len(svcModels) > 3 {
		svcModels = svcModels[:3]
	}

	for _, ev := range payload.Events {
		if ev.ReplyToken == "" {
			continue
		}

		if ev.Type == "follow" && shopErr == nil {
			_ = s.Line.SendReplyMessage(r.Context(), ev.ReplyToken, []any{s.Line.BuildShopMenuFlex(shop, svcModels)})
			continue
		}

		if ev.Type == "message" && ev.Message.Type == "text" {
			text := strings.ToLower(strings.TrimSpace(ev.Message.Text))
			if strings.Contains(text, "จอง") || strings.Contains(text, "book") || strings.Contains(text, "คิว") || strings.Contains(text, "menu") || strings.Contains(text, "บริการ") {
				if shopErr == nil {
					_ = s.Line.SendReplyMessage(r.Context(), ev.ReplyToken, []any{s.Line.BuildShopMenuFlex(shop, svcModels)})
				}
			} else if strings.Contains(text, "เช็ค") || strings.Contains(text, "ดูคิว") || strings.Contains(text, "สถานะ") {
				if ev.Source.UserID != "" {
					b, err := s.Repo.GetLatestBookingByCustomerLineID(r.Context(), ev.Source.UserID)
					if err == nil && b.Shop != nil && b.Service != nil {
						_ = s.Line.SendReplyMessage(r.Context(), ev.ReplyToken, []any{s.Line.BuildBookingSuccessFlex(b, *b.Shop, *b.Service)})
					} else {
						_ = s.Line.SendReplyMessage(r.Context(), ev.ReplyToken, []any{
							map[string]any{
								"type": "text",
								"text": "ไม่พบคิวการจองล่าสุดของคุณ สามารถแตะ \"จองคิวออนไลน์\" เพื่อเลือกวันและเวลาได้เลยครับ 📅",
							},
						})
					}
				}
			} else if shopErr == nil {
				_ = s.Line.SendReplyMessage(r.Context(), ev.ReplyToken, []any{s.Line.BuildShopMenuFlex(shop, svcModels)})
			}
		}
	}

	_ = svcs
	writeJSON(w, http.StatusOK, map[string]any{"success": true, "message": "Events processed"})
}
