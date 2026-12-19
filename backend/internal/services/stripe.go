package services

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/stripe/stripe-go/v82"
	"github.com/stripe/stripe-go/v82/billingportal/session"
	checkoutsession "github.com/stripe/stripe-go/v82/checkout/session"
	"github.com/stripe/stripe-go/v82/customer"
	"github.com/stripe/stripe-go/v82/webhook"
	"qflow/backend/internal/config"
)

type PricingPlan struct {
	ID              string `json:"id"`
	Name            string `json:"name"`
	Tagline         string `json:"tagline"`
	PriceTHB        int64  `json:"priceTHB"`
	PriceYearlyTHB  int64  `json:"priceYearlyTHB"`
	Quota           int    `json:"quota"`
}

var PricingPlans = map[string]PricingPlan{
	"basic": {
		ID:             "basic",
		Name:           "PawSoon Basic",
		Tagline:        "เหมาะสำหรับร้านอาบน้ำหรือโฮมบอร์ดดิ้งขนาดเล็กเริ่มต้นทดลองระบบ",
		PriceTHB:       0,
		PriceYearlyTHB: 0,
		Quota:          30,
	},
	"free": {
		ID:             "basic",
		Name:           "PawSoon Basic",
		Tagline:        "เหมาะสำหรับร้านอาบน้ำหรือโฮมบอร์ดดิ้งขนาดเล็กเริ่มต้นทดลองระบบ",
		PriceTHB:       0,
		PriceYearlyTHB: 0,
		Quota:          30,
	},
	"professional": {
		ID:             "professional",
		Name:           "PawSoon Grooming",
		Tagline:        "เหมาะสำหรับร้านอาบน้ำ-ตัดขน หรือโรงแรมแมว 1-2 สาขา",
		PriceTHB:       790,
		PriceYearlyTHB: 7900,
		Quota:          500,
	},
	"business": {
		ID:             "business",
		Name:           "PawSoon Hotel & Spa",
		Tagline:        "โรงแรมสัตว์เลี้ยง & เพ็ทสปา 2-5 สาขา ที่มีทีมช่างและพี่เลี้ยงหลายคน",
		PriceTHB:       1590,
		PriceYearlyTHB: 15900,
		Quota:          1500,
	},
	"enterprise": {
		ID:             "enterprise",
		Name:           "PawSoon Pet Resort",
		Tagline:        "เชนโรงแรมสัตว์เลี้ยง / แฟรนไชส์เพ็ทช็อป ไร้ข้อจำกัดสาขาและทีมงาน",
		PriceTHB:       3990,
		PriceYearlyTHB: 39900,
		Quota:          5000,
	},
}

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

func (s *StripeService) CreateCheckoutSession(plan PricingPlan, isYearly bool, customerID, shopID, merchantSlug, lineUserID, successURL, cancelURL string) (string, error) {
	unitAmount := plan.PriceTHB * 100
	interval := "month"
	cycleLabel := "รายเดือน / Monthly"
	billingCycle := "monthly"
	if isYearly {
		unitAmount = plan.PriceYearlyTHB * 100
		interval = "year"
		cycleLabel = "รายปี / Yearly"
		billingCycle = "yearly"
	}

	params := &stripe.CheckoutSessionParams{
		Mode: stripe.String(string(stripe.CheckoutSessionModeSubscription)),
		LineItems: []*stripe.CheckoutSessionLineItemParams{
			{
				PriceData: &stripe.CheckoutSessionLineItemPriceDataParams{
					Currency: stripe.String("thb"),
					ProductData: &stripe.CheckoutSessionLineItemPriceDataProductDataParams{
						Name:        stripe.String(fmt.Sprintf("%s (%s)", plan.Name, cycleLabel)),
						Description: stripe.String(fmt.Sprintf("%s • %d คิว/เดือน", plan.Tagline, plan.Quota)),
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
			"plan_id":       plan.ID,
			"billing_cycle": billingCycle,
			"line_user_id":  lineUserID,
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
