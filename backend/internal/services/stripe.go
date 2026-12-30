package services

import (
	"encoding/json"
	"fmt"
	"math"
	"strconv"
	"strings"

	"github.com/stripe/stripe-go/v82"
	"github.com/stripe/stripe-go/v82/billingportal/session"
	checkoutsession "github.com/stripe/stripe-go/v82/checkout/session"
	"github.com/stripe/stripe-go/v82/customer"
	"github.com/stripe/stripe-go/v82/webhook"
	"pawsoon/backend/internal/config"
)

type StripeService struct {
	cfg config.Config
}

func NewStripeService(cfg config.Config) *StripeService {
	if cfg.StripeSecretKey != "" && !strings.Contains(cfg.StripeSecretKey, "mock") {
		stripe.Key = cfg.StripeSecretKey
	}
	return &StripeService{cfg: cfg}
}

func (s *StripeService) IsConfigured() bool {
	return s.cfg.StripeSecretKey != "" && !strings.Contains(s.cfg.StripeSecretKey, "mock")
}

func (s *StripeService) CreateCustomer(name, phone, shopID, slug string) (string, error) {
	params := &stripe.CustomerParams{
		Name: stripe.String(name),
		Metadata: map[string]string{
			"shop_id":       shopID,
			"merchant_slug": slug,
		},
	}
	if phone != "" {
		params.Phone = stripe.String(phone)
	}
	c, err := customer.New(params)
	if err != nil {
		return "", err
	}
	return c.ID, nil
}

func (s *StripeService) CreateProCheckoutSession(isYearly bool, customerID, shopID, merchantSlug, successURL, cancelURL string) (string, error) {
	unitAmount := ProPlan.PriceTHB * 100
	interval := "month"
	cycleLabel := "รายเดือน"
	billingCycle := "monthly"
	if isYearly {
		unitAmount = ProPlan.PriceYearlyTHB * 100
		interval = "year"
		cycleLabel = "รายปี"
		billingCycle = "yearly"
	}

	params := &stripe.CheckoutSessionParams{
		Mode: stripe.String(string(stripe.CheckoutSessionModeSubscription)),
		LineItems: []*stripe.CheckoutSessionLineItemParams{
			{
				PriceData: &stripe.CheckoutSessionLineItemPriceDataParams{
					Currency: stripe.String("thb"),
					ProductData: &stripe.CheckoutSessionLineItemPriceDataProductDataParams{
						Name:        stripe.String(fmt.Sprintf("%s (%s)", ProPlan.Name, cycleLabel)),
						Description: stripe.String(fmt.Sprintf("ตรวจสลิปออโต้ %d คิว/เดือน • ไม่จำกัดสาขา & ช่าง", ProPlan.Quota)),
					},
					UnitAmount: stripe.Int64(unitAmount),
					Recurring: &stripe.CheckoutSessionLineItemPriceDataRecurringParams{
						Interval: stripe.String(interval),
					},
				},
				Quantity: stripe.Int64(1),
			},
		},
		Metadata: map[string]string{
			"shop_id":       shopID,
			"merchant_slug": merchantSlug,
			"plan_id":       ProPlan.ID,
			"billing_cycle": billingCycle,
		},
		SuccessURL: stripe.String(successURL),
		CancelURL:  stripe.String(cancelURL),
	}
	if customerID != "" {
		params.Customer = stripe.String(customerID)
	}

	sess, err := checkoutsession.New(params)
	if err != nil {
		return "", err
	}
	return sess.URL, nil
}

func (s *StripeService) CreateCreditTopupCheckoutSession(pack CreditPack, paymentMethod, customerID, shopID, merchantSlug, successURL, cancelURL string) (string, error) {
	// Stripe Hosted Checkout ignores array order when card+promptpay are combined, so isolate promptpay by default.
	methods := []string{"promptpay"}
	if paymentMethod == "card" {
		methods = []string{"card"}
	}
	params := &stripe.CheckoutSessionParams{
		Mode:               stripe.String(string(stripe.CheckoutSessionModePayment)),
		Locale:             stripe.String("th"),
		PaymentMethodTypes: stripe.StringSlice(methods),
		LineItems: []*stripe.CheckoutSessionLineItemParams{
			{
				PriceData: &stripe.CheckoutSessionLineItemPriceDataParams{
					Currency: stripe.String("thb"),
					ProductData: &stripe.CheckoutSessionLineItemPriceDataProductDataParams{
						Name:        stripe.String(fmt.Sprintf("PawSoon %s (+%d คิว)", pack.Name, pack.Credits)),
						Description: stripe.String("เครดิตตรวจสลิปมัดจำอัตโนมัติ (ไม่มีวันหมดอายุ)"),
					},
					UnitAmount: stripe.Int64(int64(math.Round(pack.AmountTHB * 100))),
				},
				Quantity: stripe.Int64(1),
			},
		},
		Metadata: map[string]string{
			"type":          "credit_topup",
			"shop_id":       shopID,
			"merchant_slug": merchantSlug,
			"pack_id":       pack.ID,
			"credits":       strconv.Itoa(pack.Credits),
		},
		SuccessURL: stripe.String(successURL),
		CancelURL:  stripe.String(cancelURL),
	}
	if customerID != "" {
		params.Customer = stripe.String(customerID)
	}

	sess, err := checkoutsession.New(params)
	if err != nil {
		return "", err
	}
	return sess.URL, nil
}

func (s *StripeService) CreatePortalSession(customerID, returnURL string) (string, error) {
	sess, err := session.New(&stripe.BillingPortalSessionParams{
		Customer:  stripe.String(customerID),
		ReturnURL: stripe.String(returnURL),
	})
	if err != nil {
		return "", err
	}
	return sess.URL, nil
}

func (s *StripeService) RetrieveSession(sessionID string) (*stripe.CheckoutSession, error) {
	return checkoutsession.Get(sessionID, nil)
}

func (s *StripeService) ConstructEvent(payload []byte, sigHeader string) (stripe.Event, error) {
	if s.cfg.StripeWebhookSecret != "" && sigHeader != "" {
		return webhook.ConstructEvent(payload, sigHeader, s.cfg.StripeWebhookSecret)
	}
	var ev stripe.Event
	err := json.Unmarshal(payload, &ev)
	return ev, err
}
