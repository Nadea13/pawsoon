package services

import (
	"testing"

	"pawsoon/backend/internal/models"
)

func TestComputeBoardingNights(t *testing.T) {
	cases := []struct {
		name    string
		in      string
		out     string
		want    int
		wantErr bool
	}{
		{name: "same-day daycare", in: "2026-12-20", out: "2026-12-20", want: 1},
		{name: "one night", in: "2026-12-20", out: "2026-12-21", want: 1},
		{name: "three nights", in: "2026-12-20", out: "2026-12-23", want: 3},
		{name: "checkout before checkin", in: "2026-12-23", out: "2026-12-20", wantErr: true},
		{name: "invalid format", in: "20-12-2026", out: "2026-12-21", wantErr: true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := ComputeBoardingNights(tc.in, tc.out)
			if tc.wantErr {
				if err == nil {
					t.Fatalf("expected error, got %d", got)
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if got != tc.want {
				t.Fatalf("got %d, want %d", got, tc.want)
			}
		})
	}
}

func TestBoardingDateRangesOverlap(t *testing.T) {
	cases := []struct {
		name                 string
		aIn, aOut, bIn, bOut string
		want                 bool
	}{
		{name: "overlapping multi-night", aIn: "2026-12-20", aOut: "2026-12-23", bIn: "2026-12-22", bOut: "2026-12-25", want: true},
		{name: "back-to-back allowed", aIn: "2026-12-20", aOut: "2026-12-22", bIn: "2026-12-22", bOut: "2026-12-24", want: false},
		{name: "same-day daycare same date", aIn: "2026-12-20", aOut: "2026-12-20", bIn: "2026-12-20", bOut: "2026-12-20", want: true},
		{name: "same-day daycare inside stay", aIn: "2026-12-21", aOut: "2026-12-21", bIn: "2026-12-20", bOut: "2026-12-23", want: true},
		{name: "daycare on checkout day allowed", aIn: "2026-12-23", aOut: "2026-12-23", bIn: "2026-12-20", bOut: "2026-12-23", want: false},
		{name: "disjoint stays", aIn: "2026-12-01", aOut: "2026-12-03", bIn: "2026-12-05", bOut: "2026-12-08", want: false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := BoardingDateRangesOverlap(tc.aIn, tc.aOut, tc.bIn, tc.bOut); got != tc.want {
				t.Fatalf("overlap(%s..%s, %s..%s) = %v, want %v", tc.aIn, tc.aOut, tc.bIn, tc.bOut, got, tc.want)
			}
			// Symmetric check
			if got := BoardingDateRangesOverlap(tc.bIn, tc.bOut, tc.aIn, tc.aOut); got != tc.want {
				t.Fatalf("symmetric overlap(%s..%s, %s..%s) = %v, want %v", tc.bIn, tc.bOut, tc.aIn, tc.aOut, got, tc.want)
			}
		})
	}
}

func TestNormalizePetCountPrices(t *testing.T) {
	maxPets, base, prices := NormalizePetCountPrices(3, 350, map[string]float64{
		"2": 550,
		"3": 700,
		"4": 900, // outside maxPets, must be dropped
	})
	if maxPets != 3 || base != 350 {
		t.Fatalf("got maxPets=%d base=%v, want 3, 350", maxPets, base)
	}
	if prices["1"] != 350 || prices["2"] != 550 || prices["3"] != 700 {
		t.Fatalf("unexpected prices: %+v", prices)
	}
	if _, ok := prices["4"]; ok {
		t.Fatalf("expected key 4 to be dropped, got %+v", prices)
	}

	// Tier "1" overrides basePrice
	_, base2, prices2 := NormalizePetCountPrices(2, 300, map[string]float64{"1": 400, "2": 650})
	if base2 != 400 || prices2["1"] != 400 {
		t.Fatalf("expected tier 1 to sync basePrice=400, got base=%v prices=%+v", base2, prices2)
	}

	// Clamping limits
	minMax, _, _ := NormalizePetCountPrices(0, 200, nil)
	if minMax != 1 {
		t.Fatalf("expected min clamp 1, got %d", minMax)
	}
	hiMax, _, _ := NormalizePetCountPrices(99, 200, nil)
	if hiMax != MaxBoardingPetsLimit {
		t.Fatalf("expected max clamp %d, got %d", MaxBoardingPetsLimit, hiMax)
	}
}

func TestResolveBoardingNightlyPrice(t *testing.T) {
	tiers := map[string]float64{"1": 350, "2": 550}
	if got := ResolveBoardingNightlyPrice(350, tiers, 2); got != 550 {
		t.Fatalf("got %v, want 550", got)
	}
	if got := ResolveBoardingNightlyPrice(350, tiers, 3); got != 350 {
		t.Fatalf("expected fallback 350, got %v", got)
	}
	if got := ResolveBoardingNightlyPrice(350, tiers, 0); got != 350 {
		t.Fatalf("expected clamped 1-pet price 350, got %v", got)
	}
}

func TestNormalizeBookingPets(t *testing.T) {
	pets, count, name, pType, pSize := NormalizeBookingPets([]models.BookingPet{
		{Name: " โมจิ ", Type: "cat", Size: "small"},
		{Name: "มอมแมม", Type: "", Size: ""},
	}, nil, nil, nil)
	if count != 2 || len(pets) != 2 {
		t.Fatalf("got count=%d len=%d, want 2", count, len(pets))
	}
	if pets[0].Name != "โมจิ" || pets[1].Type != "dog" || pets[1].Size != "small" {
		t.Fatalf("unexpected normalized pets: %+v", pets)
	}
	if name == nil || *name != "โมจิ" || pType == nil || *pType != "cat" || pSize == nil || *pSize != "small" {
		t.Fatalf("legacy fields not synced: %v %v %v", name, pType, pSize)
	}

	legacyName := "บักกี้"
	legacyPets, lCount, lName, _, _ := NormalizeBookingPets(nil, &legacyName, nil, nil)
	if lCount != 1 || len(legacyPets) != 1 || legacyPets[0].Name != "บักกี้" || lName == nil || *lName != "บักกี้" {
		t.Fatalf("legacy fallback failed: count=%d pets=%+v", lCount, legacyPets)
	}
}
