package handlers

import (
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/stripe/stripe-go/v82"
	"qflow/backend/internal/models"
	"qflow/backend/internal/services"
)

func (s *Server) CreateStripeCheckout(w http.ResponseWriter, r *http.Request) {
	var req struct {
		MerchantSlug    string `json:"merchantSlug"`
		PlanID          string `json:"planId"`
		BillingCycle    string `json:"billingCycle"`
		LineUserID      string `json:"lineUserId"`
		LineDisplayName string `json:"lineDisplayName"`
		LinePictureUrl  string `json:"linePictureUrl"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}

	plan, ok := services.PricingPlans[req.PlanID]
	if !ok {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "ไม่พบแพ็กเกจที่เลือก"})
		return
	}

	siteURL := strings.TrimRight(s.Cfg.SiteURL, "/")
	var shop *models.Shop
	isFromSettings := false
	if req.MerchantSlug != "" && req.MerchantSlug != "public" {
		if m, err := s.Repo.GetShopBySlug(r.Context(), req.MerchantSlug); err == nil {
			shop = &m
			isFromSettings = true
		}
	}

	hasExistingShops := false
	if shop == nil && req.LineUserID != "" {
		if list, err := s.Repo.ListShopsByLineUserID(r.Context(), req.LineUserID); err == nil && len(list) > 0 {
			m := list[0]
			shop = &m
			hasExistingShops = true
		}
	}

	q := url.Values{}
	if req.LineUserID != "" {
		q.Set("line_uid", req.LineUserID)
	}
	if req.LineDisplayName != "" {
		q.Set("line_name", req.LineDisplayName)
	}
	if req.LinePictureUrl != "" {
		q.Set("line_pic", req.LinePictureUrl)
	}
	lineQuery := ""
	if encoded := q.Encode(); encoded != "" {
		lineQuery = "&" + encoded
	}

	var successURL, cancelURL string
	if isFromSettings && shop != nil {
		successURL = fmt.Sprintf("%s/%s/settings?tab=billing&session_id={CHECKOUT_SESSION_ID}&upgraded=%s", siteURL, shop.Slug, plan.ID)
		cancelURL = fmt.Sprintf("%s/%s/settings?tab=billing", siteURL, shop.Slug)
	} else if hasExistingShops {
		successURL = fmt.Sprintf("%s/shops?session_id={CHECKOUT_SESSION_ID}&upgraded=%s", siteURL, plan.ID)
		cancelURL = fmt.Sprintf("%s/shops", siteURL)
	} else {
		successURL = fmt.Sprintf("%s/create-shop?plan=%s&session_id={CHECKOUT_SESSION_ID}%s", siteURL, plan.ID, lineQuery)
		cancelURL = fmt.Sprintf("%s/pricing", siteURL)
	}

	// Basic/Free or simulated mode
	if plan.ID == "basic" || plan.PriceTHB == 0 || !s.Stripe.IsConfigured() {
		if shop != nil {
			_ = s.Repo.UpdateShopSubscription(r.Context(), shop.ID, plan.ID, "active", plan.Quota, nil, nil)
			s.publishShopEvent("shops", "UPDATE", shop.ID, shop.ID, shop.Slug, shop.LineUserID, nil)
			target := fmt.Sprintf("%s/shops?upgraded=%s", siteURL, plan.ID)
			if isFromSettings {
				target = fmt.Sprintf("%s/%s/settings?tab=billing&upgraded=%s", siteURL, shop.Slug, plan.ID)
			}
			writeJSON(w, http.StatusOK, map[string]any{"success": true, "url": target, "simulated": true})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"success":   true,
			"url":       fmt.Sprintf("%s/create-shop?plan=%s%s", siteURL, plan.ID, lineQuery),
			"simulated": true,
		})
		return
	}

	var customerID, shopID string
	if shop != nil {
		shopID = shop.ID
		if shop.StripeCustomerID != nil {
			customerID = *shop.StripeCustomerID
		} else {
			cid, err := s.Stripe.CreateCustomer(shop.Name, "", shop.ID, shop.Slug)
			if err == nil {
				customerID = cid
				_ = s.Repo.UpdateShopStripeCustomerID(r.Context(), shop.ID, cid)
			}
		}
	}

	checkoutURL, err := s.Stripe.CreateCheckoutSession(plan, req.BillingCycle == "yearly", customerID, shopID, req.MerchantSlug, req.LineUserID, successURL, cancelURL)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "Stripe Error: " + err.Error()})
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"success": true, "url": checkoutURL})
}

func (s *Server) CreateStripePortal(w http.ResponseWriter, r *http.Request) {
	var req struct {
		MerchantSlug string `json:"merchantSlug"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}

	shop, err := s.Repo.GetShopBySlug(r.Context(), req.MerchantSlug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบข้อมูลร้านค้า"})
		return
	}
	if !s.Stripe.IsConfigured() {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "โหมดทดสอบ Local: สามารถดูใบเสร็จจริงได้เมื่อเชื่อมต่อ Stripe Live/Test Key"})
		return
	}

	customerID := ""
	if shop.StripeCustomerID != nil {
		customerID = *shop.StripeCustomerID
	}
	if customerID == "" {
		phone := ""
		if shop.Phone != nil {
			phone = *shop.Phone
		}
		cid, err := s.Stripe.CreateCustomer(shop.Name, phone, shop.ID, shop.Slug)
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

func (s *Server) UpgradeMerchantPlan(w http.ResponseWriter, r *http.Request) {
	var req struct {
		MerchantSlug string `json:"merchantSlug"`
		PlanID       string `json:"planId"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}

	plan, ok := services.PricingPlans[req.PlanID]
	if !ok {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid plan"})
		return
	}
	shop, err := s.Repo.GetShopBySlug(r.Context(), req.MerchantSlug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้า"})
		return
	}

	if err := s.Repo.UpdateShopSubscription(r.Context(), shop.ID, plan.ID, "active", plan.Quota, nil, nil); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}

	s.publishShopEvent("shops", "UPDATE", shop.ID, shop.ID, shop.Slug, shop.LineUserID, nil)
	writeJSON(w, http.StatusOK, map[string]any{"success": true, "plan": plan})
}

func (s *Server) SyncStripeSession(w http.ResponseWriter, r *http.Request) {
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

	planID := sess.Metadata["plan_id"]
	plan, ok := services.PricingPlans[planID]
	if !ok {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid plan from session"})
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

	shopID := sess.Metadata["shop_id"]
	if shopID != "" {
		_ = s.Repo.UpdateShopSubscription(r.Context(), shopID, plan.ID, "active", plan.Quota, custPtr, subPtr)
	} else if req.MerchantSlug != "" {
		if shop, err := s.Repo.GetShopBySlug(r.Context(), req.MerchantSlug); err == nil {
			_ = s.Repo.UpdateShopSubscription(r.Context(), shop.ID, plan.ID, "active", plan.Quota, custPtr, subPtr)
		}
	} else if lineUID := sess.Metadata["line_user_id"]; lineUID != "" {
		if shops, err := s.Repo.ListShopsByLineUserID(r.Context(), lineUID); err == nil && len(shops) > 0 {
			_ = s.Repo.UpdateShopSubscription(r.Context(), shops[0].ID, plan.ID, "active", plan.Quota, custPtr, subPtr)
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{"success": true, "plan": plan})
}

func (s *Server) StripeWebhook(w http.ResponseWriter, r *http.Request) {
	payload, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Failed to read body"})
		return
	}

	sig := r.Header.Get("Stripe-Signature")
	event, err := s.Stripe.ConstructEvent(payload, sig)
	if err != nil {
		slog.Error("Stripe webhook verification failed", "error", err)
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Webhook Error: " + err.Error()})
		return
	}

	switch event.Type {
	case "checkout.session.completed":
		var sess stripe.CheckoutSession
		if err := json.Unmarshal(event.Data.Raw, &sess); err == nil {
			planID := sess.Metadata["plan_id"]
			if plan, ok := services.PricingPlans[planID]; ok {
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
					_ = s.Repo.UpdateShopSubscription(r.Context(), shopID, plan.ID, "active", plan.Quota, custPtr, subPtr)
				} else if lineUID := sess.Metadata["line_user_id"]; lineUID != "" {
					if shops, err := s.Repo.ListShopsByLineUserID(r.Context(), lineUID); err == nil && len(shops) > 0 {
						_ = s.Repo.UpdateShopSubscription(r.Context(), shops[0].ID, plan.ID, "active", plan.Quota, custPtr, subPtr)
					}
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
			} else {
				var rawSub struct {
					CurrentPeriodEnd int64 `json:"current_period_end"`
				}
				if err := json.Unmarshal(event.Data.Raw, &rawSub); err == nil && rawSub.CurrentPeriodEnd > 0 {
					t := time.Unix(rawSub.CurrentPeriodEnd, 0).UTC()
					periodEnd = &t
				}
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
