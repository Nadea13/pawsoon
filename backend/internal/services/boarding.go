package services

import (
	"fmt"
	"time"
)

const boardingDateLayout = "2006-01-02"

// ComputeBoardingNights validates YYYY-MM-DD dates and returns 1 for same-day daycare or (checkOut - checkIn) nights.
func ComputeBoardingNights(checkIn, checkOut string) (int, error) {
	in, err := time.Parse(boardingDateLayout, checkIn)
	if err != nil {
		return 0, fmt.Errorf("รูปแบบวันที่เช็คอินไม่ถูกต้อง")
	}
	out, err := time.Parse(boardingDateLayout, checkOut)
	if err != nil {
		return 0, fmt.Errorf("รูปแบบวันที่เช็คเอาท์ไม่ถูกต้อง")
	}
	if out.Before(in) {
		return 0, fmt.Errorf("วันที่เช็คเอาท์ต้องไม่ก่อนวันที่เช็คอิน")
	}
	days := int(out.Sub(in).Hours() / 24)
	if days == 0 {
		return 1, nil
	}
	return days, nil
}

// BoardingDateRangesOverlap returns true when two stays compete for the same room.
// Multi-night stays use half-open [in, out) so morning check-out frees the room for same-day check-in.
// Same-day daycare (in == out) occupies that calendar day and overlaps any stay present on it.
func BoardingDateRangesOverlap(aIn, aOut, bIn, bOut string) bool {
	if aIn == "" || aOut == "" || bIn == "" || bOut == "" {
		return false
	}
	aDaycare := aIn == aOut
	bDaycare := bIn == bOut
	if aDaycare && bDaycare {
		return aIn == bIn
	}
	if aDaycare {
		return bIn <= aIn && aIn < bOut
	}
	if bDaycare {
		return aIn <= bIn && bIn < aOut
	}
	return aIn < bOut && aOut > bIn
}
