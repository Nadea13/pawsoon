package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/stripe/stripe-go/v82"
	"qflow/backend/internal/db"
	"qflow/backend/internal/services"
)

func (s *Server) GetBillingSummary(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}
	currentMonth := services.CurrentBangkokMonth(time.Now())
	summary, err := s.Repo.GetBillingSummary(r.Context(), shop, currentMonth, s.Cfg.PlatformPromptPayID, s.Cfg.PlatformPromptPayName)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"success": true, "summary": summary})
}

func (s *Server) VerifyTopupSlip(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	if err := r.ParseMultipartForm(10 << 20); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "ไม่สามารถอ่านไฟล์ที่อัปโหลดได้"})
		return
	}
	packID := strings.ToLower(strings.TrimSpace(r.FormValue("packId")))
	pack, ok := services.CreditPacks[packID]
	if !ok {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "ไม่พบแพ็กเกจเครดิตที่เลือก"})
		return
	}

	file, header, err := r.FormFile("slip")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "กรุณาอัปโหลดสลิปการโอนเงิน"})
		return
	}
	defer file.Close()

	fileBytes, err := io.ReadAll(io.LimitReader(file, 10<<20))
	if err != nil || len(fileBytes) == 0 {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "ไฟล์สลิปว่างเปล่า"})
		return
	}

	var slipPublicURL *string
	if s.R2.IsConfigured() {
		if uploadedURL, _, err := s.R2.Upload(r.Context(), "topup-slips", fileBytes, header.Filename, header.Header.Get("Content-Type")); err == nil && uploadedURL != "" {
			slipPublicURL = &uploadedURL
		}
	}

	ver := services.VerifySlipWithSlipOK(r.Context(), s.Cfg.SlipOKAPIKey, s.Cfg.SlipOKBranchID, fileBytes, pack.AmountTHB, s.Cfg.PlatformPromptPayID)
	if !ver.Success {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": ver.Message})
		return
	}

	topup, err := s.Repo.RecordCreditTopupTx(r.Context(), shop.ID, pack.ID, pack.Credits, pack.AmountTHB, slipPublicURL, ver.TransRef)
	if err != nil {
		if errors.Is(err, db.ErrDuplicateSlipRef) {
			writeJSON(w, http.StatusConflict, map[string]any{"success": false, "error": "สลิปนี้ถูกใช้งานไปแล้ว ไม่สามารถใช้ซ้ำได้"})
			return
		}
		slog.Error("RecordCreditTopupTx failed", "error", err, "shopId", shop.ID)
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "ไม่สามารถบันทึกเครดิตได้"})
		return
	}

	s.publishShopEvent("shops", "UPDATE", shop.ID, shop.ID, shop.Slug, shop.LineUserID, nil)
	writeJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"topup":   topup,
		"credits": pack.Credits,
		"message": fmt.Sprintf("เติมเครดิต +%d คิวเรียบร้อยแล้ว", pack.Credits),
	})
}

func (s *Server) fulfillCreditTopupSession(ctx context.Context, sess *stripe.CheckoutSession, fallbackSlug string) (int, bool, error) {
	if sess.PaymentStatus != stripe.CheckoutSessionPaymentStatusPaid {
		return 0, false, nil
	}

	packID := strings.ToLower(strings.TrimSpace(sess.Metadata["pack_id"]))
	pack, ok := services.CreditPacks[packID]
	if !ok {
		return 0, false, fmt.Errorf("unknown credit pack: %s", packID)
	}

	shopID := strings.TrimSpace(sess.Metadata["shop_id"])
	merchantSlug := strings.TrimSpace(sess.Metadata["merchant_slug"])
	if merchantSlug == "" {
		merchantSlug = fallbackSlug
	}
	if shopID == "" && merchantSlug != "" {
		shop, err := s.Repo.GetShopBySlug(ctx, merchantSlug)
		if err != nil {
			return 0, false, err
		}
		shopID = shop.ID
	}
	if shopID == "" {
		return 0, false, errors.New("missing shop_id in checkout session metadata")
	}

	_, err := s.Repo.RecordCreditTopupTx(ctx, shopID, pack.ID, pack.Credits, pack.AmountTHB, nil, sess.ID)
	if err != nil {
		if errors.Is(err, db.ErrDuplicateSlipRef) {
			return pack.Credits, true, nil
		}
		return 0, false, err
	}

	s.publishShopEvent("shops", "UPDATE", shopID, shopID, merchantSlug, nil, nil)
	return pack.Credits, true, nil
}

func (s *Server) CreateTopupCheckout(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	var req struct {
		PackID        string `json:"packId"`
		PaymentMethod string `json:"paymentMethod"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}

	pack, ok := services.CreditPacks[strings.ToLower(strings.TrimSpace(req.PackID))]
	if !ok {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "ไม่พบแพ็กเกจเครดิตที่เลือก"})
		return
	}

	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	siteURL := strings.TrimRight(s.Cfg.SiteURL, "/")
	if !s.Stripe.IsConfigured() {
		simRef := fmt.Sprintf("sim-topup-%d", time.Now().UnixNano())
		if _, err := s.Repo.RecordCreditTopupTx(r.Context(), shop.ID, pack.ID, pack.Credits, pack.AmountTHB, nil, simRef); err != nil {
			slog.Error("simulated RecordCreditTopupTx failed", "error", err, "shopId", shop.ID)
			writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "ไม่สามารถบันทึกเครดิตได้"})
			return
		}
		s.publishShopEvent("shops", "UPDATE", shop.ID, shop.ID, shop.Slug, shop.LineUserID, nil)
		writeJSON(w, http.StatusOK, map[string]any{
			"success":   true,
			"simulated": true,
			"credits":   pack.Credits,
			"message":   fmt.Sprintf("เติมเครดิต +%d คิวเรียบร้อยแล้ว (โหมดทดสอบ)", pack.Credits),
		})
		return
	}

	customerID := ""
	if shop.StripeCustomerID != nil {
		customerID = *shop.StripeCustomerID
	} else {
		cid, err := s.Stripe.CreateCustomer(shop.Name, "", shop.ID, shop.Slug)
		if err == nil {
			customerID = cid
			_ = s.Repo.UpdateShopStripeCustomerID(r.Context(), shop.ID, cid)
		}
	}

	successURL := fmt.Sprintf("%s/%s/settings?tab=billing&session_id={CHECKOUT_SESSION_ID}&topup=1", siteURL, shop.Slug)
	cancelURL := fmt.Sprintf("%s/%s/settings?tab=billing", siteURL, shop.Slug)
	checkoutURL, err := s.Stripe.CreateCreditTopupCheckoutSession(pack, strings.ToLower(strings.TrimSpace(req.PaymentMethod)), customerID, shop.ID, shop.Slug, successURL, cancelURL)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "Stripe Error: " + err.Error()})
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"success": true, "url": checkoutURL})
}

func (s *Server) CreateProCheckout(w http.ResponseWriter, r *http.Request) {
	var req struct {
		MerchantSlug string `json:"merchantSlug"`
		BillingCycle string `json:"billingCycle"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}

	shop, err := s.Repo.GetShopBySlug(r.Context(), req.MerchantSlug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	siteURL := strings.TrimRight(s.Cfg.SiteURL, "/")
	if !s.Stripe.IsConfigured() {
		_ = s.Repo.UpdateShopSubscription(r.Context(), shop.ID, services.ProPlan.ID, "active", services.ProPlan.Quota, nil, nil)
		s.publishShopEvent("shops", "UPDATE", shop.ID, shop.ID, shop.Slug, shop.LineUserID, nil)
		writeJSON(w, http.StatusOK, map[string]any{
			"success":   true,
			"simulated": true,
			"url":       fmt.Sprintf("%s/%s/settings?tab=billing&upgraded=pro", siteURL, shop.Slug),
		})
		return
	}

	customerID := ""
	if shop.StripeCustomerID != nil {
		customerID = *shop.StripeCustomerID
	} else {
		cid, err := s.Stripe.CreateCustomer(shop.Name, "", shop.ID, shop.Slug)
		if err == nil {
			customerID = cid
			_ = s.Repo.UpdateShopStripeCustomerID(r.Context(), shop.ID, cid)
		}
	}

	successURL := fmt.Sprintf("%s/%s/settings?tab=billing&session_id={CHECKOUT_SESSION_ID}&upgraded=pro", siteURL, shop.Slug)
	cancelURL := fmt.Sprintf("%s/%s/settings?tab=billing", siteURL, shop.Slug)
	checkoutURL, err := s.Stripe.CreateProCheckoutSession(req.BillingCycle == "yearly", customerID, shop.ID, shop.Slug, successURL, cancelURL)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "Stripe Error: " + err.Error()})
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"success": true, "url": checkoutURL})
}

func (s *Server) CreateProPortal(w http.ResponseWriter, r *http.Request) {
	var req struct {
		MerchantSlug string `json:"merchantSlug"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}

	shop, err := s.Repo.GetShopBySlug(r.Context(), req.MerchantSlug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}
	if !s.Stripe.IsConfigured() {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "โหมดทดสอบ Local: จะเปิดหน้าใบเสร็จได้เมื่อตั้งค่า Stripe Key"})
		return
	}

	customerID := ""
	if shop.StripeCustomerID != nil {
		customerID = *shop.StripeCustomerID
	}
	if customerID == "" {
		cid, err := s.Stripe.CreateCustomer(shop.Name, "", shop.ID, shop.Slug)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
			return
		}
		customerID = cid
		_ = s.Repo.UpdateShopStripeCustomerID(r.Context(), shop.ID, cid)
	}

	returnURL := fmt.Sprintf("%s/%s/settings?tab=billing", strings.TrimRight(s.Cfg.SiteURL, "/"), shop.Slug)
	portalURL, err := s.Stripe.CreatePortalSession(customerID, returnURL)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"success": true, "url": portalURL})
}

func (s *Server) SyncProSession(w http.ResponseWriter, r *http.Request) {
	var req struct {
		SessionID    string `json:"sessionId"`
		MerchantSlug string `json:"merchantSlug"`
	}
	if err := decodeJSON(r, &req); err != nil || req.SessionID == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "No session ID provided"})
		return
	}
	if !s.Stripe.IsConfigured() {
		writeJSON(w, http.StatusOK, map[string]any{"success": true})
		return
	}

	sess, err := s.Stripe.RetrieveSession(req.SessionID)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": err.Error()})
		return
	}

	if sess.Metadata["type"] == "credit_topup" {
		credits, fulfilled, err := s.fulfillCreditTopupSession(r.Context(), sess, req.MerchantSlug)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"success": fulfilled,
			"type":    "credit_topup",
			"credits": credits,
		})
		return
	}

	var custPtr, subPtr *string
	if sess.Customer != nil && sess.Customer.ID != "" {
		v := sess.Customer.ID
		custPtr = &v
	}
	if sess.Subscription != nil && sess.Subscription.ID != "" {
		v := sess.Subscription.ID
		subPtr = &v
	}

	if shopID := sess.Metadata["shop_id"]; shopID != "" {
		_ = s.Repo.UpdateShopSubscription(r.Context(), shopID, services.ProPlan.ID, "active", services.ProPlan.Quota, custPtr, subPtr)
	} else if req.MerchantSlug != "" {
		if shop, err := s.Repo.GetShopBySlug(r.Context(), req.MerchantSlug); err == nil {
			_ = s.Repo.UpdateShopSubscription(r.Context(), shop.ID, services.ProPlan.ID, "active", services.ProPlan.Quota, custPtr, subPtr)
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"success": true, "type": "pro"})
}

func (s *Server) StripeWebhook(w http.ResponseWriter, r *http.Request) {
	payload, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Failed to read body"})
		return
	}

	event, err := s.Stripe.ConstructEvent(payload, r.Header.Get("Stripe-Signature"))
	if err != nil {
		slog.Error("Stripe webhook verification failed", "error", err)
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Webhook Error: " + err.Error()})
		return
	}

	switch event.Type {
	case "checkout.session.completed", "checkout.session.async_payment_succeeded":
		var sess stripe.CheckoutSession
		if err := json.Unmarshal(event.Data.Raw, &sess); err == nil {
			if sess.Metadata["type"] == "credit_topup" {
				if _, _, err := s.fulfillCreditTopupSession(r.Context(), &sess, sess.Metadata["merchant_slug"]); err != nil {
					slog.Error("fulfillCreditTopupSession webhook failed", "error", err, "sessionId", sess.ID)
				}
			} else if event.Type == "checkout.session.completed" {
				var custPtr, subPtr *string
				if sess.Customer != nil && sess.Customer.ID != "" {
					v := sess.Customer.ID
					custPtr = &v
				}
				if sess.Subscription != nil && sess.Subscription.ID != "" {
					v := sess.Subscription.ID
					subPtr = &v
				}
				if shopID := sess.Metadata["shop_id"]; shopID != "" {
					_ = s.Repo.UpdateShopSubscription(r.Context(), shopID, services.ProPlan.ID, "active", services.ProPlan.Quota, custPtr, subPtr)
				}
			}
		}
	case "customer.subscription.updated":
		var sub stripe.Subscription
		if err := json.Unmarshal(event.Data.Raw, &sub); err == nil && sub.Customer != nil {
			var periodEnd *time.Time
			if sub.Items != nil && len(sub.Items.Data) > 0 && sub.Items.Data[0].CurrentPeriodEnd > 0 {
				t := time.Unix(sub.Items.Data[0].CurrentPeriodEnd, 0).UTC()
				periodEnd = &t
			}
			_ = s.Repo.UpdateSubscriptionByStripeCustomer(r.Context(), sub.Customer.ID, string(sub.Status), periodEnd)
		}
	case "customer.subscription.deleted":
		var sub stripe.Subscription
		if err := json.Unmarshal(event.Data.Raw, &sub); err == nil && sub.Customer != nil {
			_ = s.Repo.UpdateSubscriptionByStripeCustomer(r.Context(), sub.Customer.ID, "canceled", nil)
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{"received": true})
}
