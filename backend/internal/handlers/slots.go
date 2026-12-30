package handlers

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"pawsoon/backend/internal/models"
	"pawsoon/backend/internal/services"
)

func (s *Server) GetAvailableSlots(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	if slug == "" {
		slug = strings.TrimSpace(r.URL.Query().Get("merchantSlug"))
	}
	dateStr := strings.TrimSpace(r.URL.Query().Get("date"))
	durationMin, _ := strconv.Atoi(r.URL.Query().Get("duration"))
	if durationMin <= 0 {
		durationMin = 60
	}
	branchID := strings.TrimSpace(r.URL.Query().Get("branchId"))
	staffID := strings.TrimSpace(r.URL.Query().Get("staffId"))

	if slug == "" || dateStr == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Missing merchantSlug or date"})
		return
	}

	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "Merchant not found"})
		return
	}

	var branch *models.Branch
	var branchPtr *string
	if branchID != "" {
		branchPtr = &branchID
		if b, err := s.Repo.GetBranchByID(r.Context(), branchID); err == nil {
			branch = &b
		}
	}

	startOfDay, err1 := time.Parse(time.RFC3339, fmt.Sprintf("%sT00:00:00+07:00", dateStr))
	endOfDay, err2 := time.Parse(time.RFC3339, fmt.Sprintf("%sT23:59:59+07:00", dateStr))
	if err1 != nil || err2 != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Invalid date format (expected YYYY-MM-DD)"})
		return
	}

	bookings, _ := s.Repo.ListBookingsForSlotCheck(r.Context(), shop.ID, branchPtr, startOfDay, endOfDay)
	blockedSlots, _ := s.Repo.ListSlotsByRange(r.Context(), shop.ID, startOfDay, endOfDay)
	staffList, _ := s.Repo.ListActiveStaffForBranch(r.Context(), shop.ID, branchPtr)

	slots := services.ComputeAvailableSlots(services.ComputeSlotsParams{
		Merchant:         shop,
		Branch:           branch,
		StaffID:          staffID,
		StaffList:        staffList,
		DateStr:          dateStr,
		DurationMin:      durationMin,
		ExistingBookings: bookings,
		BlockedSlots:     blockedSlots,
	})

	writeJSON(w, http.StatusOK, map[string]any{
		"slots":    slots,
		"merchant": shop,
		"branch":   branch,
	})
}

func (s *Server) GetBoardingAvailability(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	checkIn := strings.TrimSpace(r.URL.Query().Get("checkIn"))
	checkOut := strings.TrimSpace(r.URL.Query().Get("checkOut"))
	if slug == "" || checkIn == "" || checkOut == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "กรุณาระบุวันที่เช็คอินและเช็คเอาท์"})
		return
	}
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}
	rooms, err := s.Repo.GetBoardingAvailability(r.Context(), shop.ID, checkIn, checkOut)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"rooms":   rooms,
	})
}
