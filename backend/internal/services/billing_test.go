package services

import (
	"testing"

	"pawsoon/backend/internal/models"
)

func TestResolveVerificationMode(t *testing.T) {
	month := "2026-12"
	cases := []struct {
		name      string
		shop      models.Shop
		wantMode  string
		wantRem   int
		wantAlert bool
		wantReset bool
	}{
		{
			name:     "free within monthly quota",
			shop:     models.Shop{Plan: "free", QuotaMonth: month, UsedSlipsThisMonth: 10, CreditBalance: 0},
			wantMode: ModeAutoMonthly,
			wantRem:  19,
		},
		{
			name:      "low balance triggers alert once",
			shop:      models.Shop{Plan: "free", QuotaMonth: month, UsedSlipsThisMonth: 24, CreditBalance: 0},
			wantMode:  ModeAutoMonthly,
			wantRem:   5,
			wantAlert: true,
		},
		{
			name:     "already alerted this month skips alert",
			shop:     models.Shop{Plan: "free", QuotaMonth: month, UsedSlipsThisMonth: 25, CreditBalance: 0, LowBalanceAlertMonth: &month},
			wantMode: ModeAutoMonthly,
			wantRem:  4,
		},
		{
			name:      "uses credit after monthly exhausted",
			shop:      models.Shop{Plan: "free", QuotaMonth: month, UsedSlipsThisMonth: 30, CreditBalance: 10, LowBalanceAlertMonth: &month},
			wantMode:  ModeAutoCredit,
			wantRem:   9,
		},
		{
			name:     "uses grace buffer after monthly and credits exhausted",
			shop:     models.Shop{Plan: "free", QuotaMonth: month, UsedSlipsThisMonth: 30, CreditBalance: 0, GraceUsedThisMonth: 1, LowBalanceAlertMonth: &month},
			wantMode: ModeAutoGrace,
			wantRem:  0,
		},
		{
			name:     "falls back to manual only when all exhausted",
			shop:     models.Shop{Plan: "free", QuotaMonth: month, UsedSlipsThisMonth: 30, CreditBalance: 0, GraceUsedThisMonth: 3, LowBalanceAlertMonth: &month},
			wantMode: ModeManualOnly,
			wantRem:  0,
		},
		{
			name:      "new month resets monthly usage and grace",
			shop:      models.Shop{Plan: "free", QuotaMonth: "2026-11", UsedSlipsThisMonth: 30, GraceUsedThisMonth: 3, CreditBalance: 0},
			wantMode:  ModeAutoMonthly,
			wantRem:   29,
			wantReset: true,
		},
		{
			name:     "pro uses 1000 monthly quota",
			shop:     models.Shop{Plan: "pro", QuotaMonth: month, UsedSlipsThisMonth: 500},
			wantMode: ModeAutoMonthly,
			wantRem:  499,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := ResolveVerificationMode(tc.shop, month)
			if got.Mode != tc.wantMode || got.RemainingTotalAfter != tc.wantRem || got.ShouldSendLowBalanceAlert != tc.wantAlert || got.ResetMonth != tc.wantReset {
				t.Fatalf("got %+v, want mode=%s rem=%d alert=%v reset=%v", got, tc.wantMode, tc.wantRem, tc.wantAlert, tc.wantReset)
			}
		})
	}
}

func TestShouldSuggestProUpgrade(t *testing.T) {
	if ShouldSuggestProUpgrade("pro", 300) {
		t.Fatalf("pro shop should not get upgrade nudge")
	}
	if ShouldSuggestProUpgrade("free", 249) {
		t.Fatalf("below threshold should not suggest pro")
	}
	if !ShouldSuggestProUpgrade("free", 250) {
		t.Fatalf("at break-even threshold should suggest pro")
	}
}
