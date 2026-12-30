package services

import (
	"testing"
	"time"

	"pawsoon/backend/internal/models"
)

func strPtr(s string) *string { return &s }

func TestComputeAvailableSlots_BreakClosedPastAndCapacity(t *testing.T) {
	dateStr := "2026-12-21" // Monday (Weekday = 1)
	now, _ := CreateBangkokDate(dateStr, "09:00:00")

	merchant := models.Shop{
		OpenTime:        "10:00:00",
		CloseTime:       "14:00:00",
		SlotIntervalMin: 60,
		HasBreak:        true,
		BreakStartTime:  strPtr("12:00:00"),
		BreakEndTime:    strPtr("13:00:00"),
		ClosedDays:      []int{0}, // Closed Sunday only
	}

	staff1 := models.Staff{ID: "staff-1", IsActive: true}
	staff2 := models.Staff{ID: "staff-2", IsActive: true}

	b10Start, _ := CreateBangkokDate(dateStr, "10:00:00")
	b10End, _ := CreateBangkokDate(dateStr, "11:00:00")
	b11Start, _ := CreateBangkokDate(dateStr, "11:00:00")
	b11End, _ := CreateBangkokDate(dateStr, "12:00:00")

	bookings := []models.Booking{
		{
			ID:        "b1",
			StaffID:   strPtr("staff-1"),
			StartTime: b10Start,
			EndTime:   b10End,
			Status:    "confirmed",
			CreatedAt: now,
		},
		// Expired pending_payment (> 10 min) should NOT block slot
		{
			ID:        "b2",
			StaffID:   strPtr("staff-2"),
			StartTime: b10Start,
			EndTime:   b10End,
			Status:    "pending_payment",
			CreatedAt: now.Add(-15 * time.Minute),
		},
	}

	blocked := []models.Slot{
		{
			ID:        "sl1",
			StartTime: b11Start,
			EndTime:   b11End,
			IsBlocked: true,
		},
	}

	slots := ComputeAvailableSlots(ComputeSlotsParams{
		Merchant:         merchant,
		StaffList:        []models.Staff{staff1, staff2},
		DateStr:          dateStr,
		DurationMin:      60,
		ExistingBookings: bookings,
		BlockedSlots:     blocked,
		Now:              now,
	})

	// Expect 10:00, 11:00, 12:00, 13:00 -> 4 slots
	if len(slots) != 4 {
		t.Fatalf("expected 4 slots, got %d", len(slots))
	}

	// 10:00 -> capacity 2, booked 1 -> available
	if !slots[0].IsAvailable || slots[0].Capacity != 2 || slots[0].BookedCount != 1 || slots[0].RemainingCapacity != 1 {
		t.Fatalf("unexpected 10:00 slot state: %+v", slots[0])
	}
	// 11:00 -> blocked
	if slots[1].IsAvailable || slots[1].Reason != "ปิดรับรอบนี้" {
		t.Fatalf("expected 11:00 blocked, got %+v", slots[1])
	}
	// 12:00 -> break time
	if slots[2].IsAvailable || slots[2].Reason != "เวลาพัก" {
		t.Fatalf("expected 12:00 break, got %+v", slots[2])
	}
	// 13:00 -> available with 0 booked
	if !slots[3].IsAvailable || slots[3].RemainingCapacity != 2 {
		t.Fatalf("expected 13:00 fully available, got %+v", slots[3])
	}

	// Specific staff-1 at 10:00 should be unavailable
	staffSlots := ComputeAvailableSlots(ComputeSlotsParams{
		Merchant:         merchant,
		StaffID:          "staff-1",
		StaffList:        []models.Staff{staff1, staff2},
		DateStr:          dateStr,
		DurationMin:      60,
		ExistingBookings: bookings,
		Now:              now,
	})
	if staffSlots[0].IsAvailable || staffSlots[0].Reason != "ช่างติดคิวแล้ว" {
		t.Fatalf("expected staff-1 busy at 10:00, got %+v", staffSlots[0])
	}

	// Closed Sunday check (2026-12-20 is Sunday)
	sundaySlots := ComputeAvailableSlots(ComputeSlotsParams{
		Merchant:    merchant,
		DateStr:     "2026-12-20",
		DurationMin: 60,
		Now:         now,
	})
	if len(sundaySlots) != 0 {
		t.Fatalf("expected 0 slots on closed Sunday, got %d", len(sundaySlots))
	}
}
