package services

import "testing"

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
