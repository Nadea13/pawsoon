package services

import (
	"fmt"
	"strconv"
	"strings"
	"time"

	"pawsoon/backend/internal/models"
)

var BangkokLoc = time.FixedZone("Asia/Bangkok", 7*3600)

type ComputeSlotsParams struct {
	Merchant         models.Shop
	Branch           *models.Branch
	StaffID          string
	StaffList        []models.Staff
	DateStr          string // YYYY-MM-DD
	DurationMin      int
	ExistingBookings []models.Booking
	BlockedSlots     []models.Slot
	Now              time.Time
}

func CreateBangkokDate(dateStr, timeStr string) (time.Time, error) {
	parts := strings.Split(strings.TrimSpace(timeStr), ":")
	h := 0
	m := 0
	s := 0
	var err error
	if len(parts) >= 1 && parts[0] != "" {
		if h, err = strconv.Atoi(parts[0]); err != nil {
			return time.Time{}, err
		}
	}
	if len(parts) >= 2 && parts[1] != "" {
		if m, err = strconv.Atoi(parts[1]); err != nil {
			return time.Time{}, err
		}
	}
	if len(parts) >= 3 && parts[2] != "" {
		if s, err = strconv.Atoi(parts[2]); err != nil {
			return time.Time{}, err
		}
	}
	d, err := time.ParseInLocation("2006-01-02", dateStr, BangkokLoc)
	if err != nil {
		return time.Time{}, err
	}
	return time.Date(d.Year(), d.Month(), d.Day(), h, m, s, 0, BangkokLoc), nil
}

func FormatBangkokTime(t time.Time) string {
	return t.In(BangkokLoc).Format("15:04")
}

func FormatBangkokDate(t time.Time) string {
	return t.In(BangkokLoc).Format("02/01/2006")
}

func FormatBangkokDateTime(t time.Time) string {
	return t.In(BangkokLoc).Format("02/01/2006 15:04")
}

func ComputeAvailableSlots(p ComputeSlotsParams) []models.TimeSlotOption {
	now := p.Now
	if now.IsZero() {
		now = time.Now()
	}

	openTime := p.Merchant.OpenTime
	if p.Branch != nil && p.Branch.OpenTime != nil && *p.Branch.OpenTime != "" {
		openTime = *p.Branch.OpenTime
	}
	closeTime := p.Merchant.CloseTime
	if p.Branch != nil && p.Branch.CloseTime != nil && *p.Branch.CloseTime != "" {
		closeTime = *p.Branch.CloseTime
	}

	intervalMin := p.Merchant.SlotIntervalMin
	if intervalMin <= 0 {
		intervalMin = 30
	}
	durationMin := p.DurationMin
	if durationMin <= 0 {
		durationMin = 60
	}

	selectedDateBangkok, err := CreateBangkokDate(p.DateStr, "12:00:00")
	if err != nil {
		return []models.TimeSlotOption{}
	}
	dayOfWeek := int(selectedDateBangkok.Weekday()) // Sunday = 0 .. Saturday = 6

	closedDays := p.Merchant.ClosedDays
	if p.Branch != nil && len(p.Branch.ClosedDays) > 0 {
		closedDays = p.Branch.ClosedDays
	}
	for _, cd := range closedDays {
		if cd == dayOfWeek {
			return []models.TimeSlotOption{}
		}
	}

	currentSlotStart, err := CreateBangkokDate(p.DateStr, openTime)
	if err != nil {
		return []models.TimeSlotOption{}
	}
	dayCloseTime, err := CreateBangkokDate(p.DateStr, closeTime)
	if err != nil {
		return []models.TimeSlotOption{}
	}

	var activeStaff []models.Staff
	for _, s := range p.StaffList {
		if !s.IsActive {
			continue
		}
		if p.Branch != nil && p.Branch.ID != "" && s.BranchID != nil && *s.BranchID != "" && *s.BranchID != p.Branch.ID {
			continue
		}
		activeStaff = append(activeStaff, s)
	}

	isSpecificStaff := strings.TrimSpace(p.StaffID) != ""
	totalCapacity := 1
	if !isSpecificStaff {
		if len(activeStaff) > 1 {
			totalCapacity = len(activeStaff)
		}
	}

	hasBreak := p.Merchant.HasBreak
	breakStartStr := p.Merchant.BreakStartTime
	breakEndStr := p.Merchant.BreakEndTime
	if p.Branch != nil {
		hasBreak = p.Branch.HasBreak
		if p.Branch.BreakStartTime != nil && *p.Branch.BreakStartTime != "" {
			breakStartStr = p.Branch.BreakStartTime
		}
		if p.Branch.BreakEndTime != nil && *p.Branch.BreakEndTime != "" {
			breakEndStr = p.Branch.BreakEndTime
		}
	}

	var breakStart, breakEnd time.Time
	hasValidBreak := false
	if hasBreak && breakStartStr != nil && *breakStartStr != "" && breakEndStr != nil && *breakEndStr != "" {
		bs, err1 := CreateBangkokDate(p.DateStr, *breakStartStr)
		be, err2 := CreateBangkokDate(p.DateStr, *breakEndStr)
		if err1 == nil && err2 == nil {
			breakStart = bs
			breakEnd = be
			hasValidBreak = true
		}
	}

	slots := make([]models.TimeSlotOption, 0)

	for {
		currentSlotEnd := currentSlotStart.Add(time.Duration(durationMin) * time.Minute)
		if currentSlotEnd.After(dayCloseTime) {
			break
		}

		isPast := currentSlotStart.Before(now)

		// Filter overlapping active bookings
		var overlapping []models.Booking
		for _, b := range p.ExistingBookings {
			if b.Status == "cancelled" {
				continue
			}
			if b.Status == "pending_payment" && !b.CreatedAt.IsZero() {
				if now.Sub(b.CreatedAt) > 10*time.Minute {
					continue
				}
			}
			if currentSlotStart.Before(b.EndTime) && currentSlotEnd.After(b.StartTime) {
				overlapping = append(overlapping, b)
			}
		}

		isBooked := false
		bookedCount := 0

		if isSpecificStaff {
			staffCap := len(activeStaff)
			if staffCap == 0 {
				staffCap = 1
			}
			for _, b := range overlapping {
				if b.StaffID != nil && *b.StaffID != "" {
					if *b.StaffID == p.StaffID {
						isBooked = true
						break
					}
				} else if len(overlapping) >= staffCap {
					isBooked = true
					break
				}
			}
			if isBooked {
				bookedCount = 1
			}
		} else {
			bookedCount = len(overlapping)
			isBooked = bookedCount >= totalCapacity
		}

		isBlocked := false
		for _, sl := range p.BlockedSlots {
			if !sl.IsBlocked {
				continue
			}
			if currentSlotStart.Before(sl.EndTime) && currentSlotEnd.After(sl.StartTime) {
				isBlocked = true
				break
			}
		}

		isDuringBreak := false
		if hasValidBreak {
			if currentSlotStart.Before(breakEnd) && currentSlotEnd.After(breakStart) {
				isDuringBreak = true
			}
		}

		var reason string
		switch {
		case isPast:
			reason = "หมดเวลาจอง"
		case isDuringBreak:
			reason = "เวลาพัก"
		case isBlocked:
			reason = "ปิดรับรอบนี้"
		case isBooked:
			if isSpecificStaff {
				reason = "ช่างติดคิวแล้ว"
			} else {
				reason = "คิวเต็มแล้ว"
			}
		}

		isAvailable := !isPast && !isDuringBreak && !isBooked && !isBlocked
		remainingCapacity := totalCapacity - bookedCount
		if remainingCapacity < 0 {
			remainingCapacity = 0
		}

		slots = append(slots, models.TimeSlotOption{
			StartTime:         currentSlotStart.UTC().Format("2006-01-02T15:04:05.000Z"),
			EndTime:           currentSlotEnd.UTC().Format("2006-01-02T15:04:05.000Z"),
			DisplayTime:       fmt.Sprintf("%s - %s", FormatBangkokTime(currentSlotStart), FormatBangkokTime(currentSlotEnd)),
			IsAvailable:       isAvailable,
			Reason:            reason,
			Capacity:          totalCapacity,
			BookedCount:       bookedCount,
			RemainingCapacity: remainingCapacity,
		})

		currentSlotStart = currentSlotStart.Add(time.Duration(intervalMin) * time.Minute)
	}

	return slots
}
