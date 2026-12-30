package services

import (
	"time"

	"pawsoon/backend/internal/models"
)

const (
	FreeMonthlyQuota         = 30
	ProMonthlyQuota          = 1000
	GraceBufferLimit         = 3
	LowBalanceThreshold      = 5
	BreakEvenMonthlyBookings = 250

	ModeAutoMonthly = "auto_monthly"
	ModeAutoCredit  = "auto_credit"
	ModeAutoGrace   = "auto_grace"
	ModeManualOnly  = "manual_only"
)

type CreditPack struct {
	ID        string  `json:"id"`
	Name      string  `json:"name"`
	Credits   int     `json:"credits"`
	AmountTHB float64 `json:"amount_thb"`
}

var CreditPacks = map[string]CreditPack{
	"starter": {ID: "starter", Name: "Starter Pack", Credits: 50, AmountTHB: 99},
	"value":   {ID: "value", Name: "Value Pack", Credits: 120, AmountTHB: 199},
	"bulk":    {ID: "bulk", Name: "Bulk Pack", Credits: 350, AmountTHB: 499},
}

type ProPlanSpec struct {
	ID             string `json:"id"`
	Name           string `json:"name"`
	PriceTHB       int64  `json:"priceTHB"`
	PriceYearlyTHB int64  `json:"priceYearlyTHB"`
	Quota          int    `json:"quota"`
}

var ProPlan = ProPlanSpec{
	ID:             "pro",
	Name:           "PawSoon Pro",
	PriceTHB:       490,
	PriceYearlyTHB: 4900,
	Quota:          ProMonthlyQuota,
}

func CurrentBangkokMonth(now time.Time) string {
	bkk := time.FixedZone("Asia/Bangkok", 7*3600)
	return now.In(bkk).Format("2006-01")
}

func EffectiveMonthlyQuota(plan string) int {
	if plan == "pro" {
		return ProMonthlyQuota
	}
	return FreeMonthlyQuota
}

type VerificationDecision struct {
	Mode                    string
	ResetMonth              bool
	RemainingTotalAfter     int
	ShouldSendLowBalanceAlert bool
}

// ResolveVerificationMode chooses auto_monthly -> auto_credit -> auto_grace -> manual_only without ever blocking bookings.
func ResolveVerificationMode(shop models.Shop, currentMonth string) VerificationDecision {
	used := shop.UsedSlipsThisMonth
	graceUsed := shop.GraceUsedThisMonth
	reset := shop.QuotaMonth != currentMonth
	if reset {
		used = 0
		graceUsed = 0
	}

	monthlyQuota := EffectiveMonthlyQuota(shop.Plan)
	monthlyRem := monthlyQuota - used
	if monthlyRem < 0 {
		monthlyRem = 0
	}
	creditRem := shop.CreditBalance
	if creditRem < 0 {
		creditRem = 0
	}
	graceRem := GraceBufferLimit - graceUsed
	if graceRem < 0 {
		graceRem = 0
	}

	d := VerificationDecision{ResetMonth: reset}
	switch {
	case monthlyRem > 0:
		d.Mode = ModeAutoMonthly
		d.RemainingTotalAfter = (monthlyRem - 1) + creditRem
	case creditRem > 0:
		d.Mode = ModeAutoCredit
		d.RemainingTotalAfter = creditRem - 1
	case graceRem > 0:
		d.Mode = ModeAutoGrace
		d.RemainingTotalAfter = 0
	default:
		d.Mode = ModeManualOnly
		d.RemainingTotalAfter = 0
	}

	alreadyAlerted := shop.LowBalanceAlertMonth != nil && *shop.LowBalanceAlertMonth == currentMonth
	if d.Mode != ModeManualOnly && d.RemainingTotalAfter <= LowBalanceThreshold && !alreadyAlerted {
		d.ShouldSendLowBalanceAlert = true
	}
	return d
}

// ShouldSuggestProUpgrade recommends Pro (490 THB/mo) when a free shop exceeds break-even monthly volume.
func ShouldSuggestProUpgrade(plan string, usedThisMonth int) bool {
	return plan != "pro" && usedThisMonth >= BreakEvenMonthlyBookings
}
