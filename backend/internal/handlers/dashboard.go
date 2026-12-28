package handlers

import (
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"qflow/backend/internal/db"
	"qflow/backend/internal/models"
	"qflow/backend/internal/services"
)

func (s *Server) GetDashboardOverview(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	bookings, _ := s.Repo.ListDashboardBookings(r.Context(), shop.ID)
	svcs, _ := s.Repo.ListServicesByShop(r.Context(), shop.ID, false)
	branches, _ := s.Repo.ListBranchesByShop(r.Context(), shop.ID, false)
	staff, _ := s.Repo.ListStaffByShop(r.Context(), shop.ID, false)
	slots, _ := s.Repo.ListAllSlotsByShop(r.Context(), shop.ID)

	writeJSON(w, http.StatusOK, map[string]any{
		"success":      true,
		"shop":         shop,
		"merchant":     shop,
		"bookings":     bookings,
		"services":     svcs,
		"branches":     branches,
		"staff":        staff,
		"blockedSlots": slots,
	})
}

func (s *Server) UpdateBookingStatus(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	bookingID := chi.URLParam(r, "id")
	var req struct {
		Status string `json:"status"`
	}
	if err := decodeJSON(r, &req); err != nil || req.Status == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid status"})
		return
	}

	shop, _ := s.Repo.GetShopBySlug(r.Context(), slug)
	booking, _ := s.Repo.GetBookingWithRelations(r.Context(), bookingID)

	if err := s.Repo.UpdateBookingStatus(r.Context(), bookingID, req.Status); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}

	slog.Info("Booking status updated", "bookingId", bookingID, "status", req.Status, "slug", slug)
	var stPtr *time.Time
	if !booking.StartTime.IsZero() {
		stPtr = &booking.StartTime
	}
	s.publishShopEvent("bookings", "UPDATE", bookingID, shop.ID, slug, shop.LineUserID, stPtr)

	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

func (s *Server) CreateManualBooking(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	var req struct {
		ServiceID      string  `json:"serviceId"`
		BranchID       *string `json:"branchId"`
		StaffID        *string `json:"staffId"`
		StartTime      string  `json:"startTime"`
		EndTime        string  `json:"endTime"`
		CustomerName   string  `json:"customerName"`
		CustomerPhone  string  `json:"customerPhone"`
		CustomerLineID *string `json:"customerLineId"`
		Notes          string  `json:"notes"`
		BookingType    string  `json:"bookingType"`
		CheckInDate    *string `json:"checkInDate"`
		CheckOutDate   *string `json:"checkOutDate"`
		PetName        *string             `json:"petName"`
		PetType        *string             `json:"petType"`
		PetSize        *string             `json:"petSize"`
		Pets           []models.BookingPet `json:"pets"`
		DepositAmount  float64             `json:"depositAmount"`
		Status         string              `json:"status"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}

	bookingType := "grooming"
	if strings.ToLower(strings.TrimSpace(req.BookingType)) == "boarding" {
		bookingType = "boarding"
	}
	var startTime, endTime time.Time
	var checkInPtr, checkOutPtr *string
	nights := 1
	var totalPrice float64
	var svcMaxPets = 1
	var svcPetTiers map[string]float64
	var svcBasePrice float64
	if svc, err := s.Repo.GetServiceByID(r.Context(), req.ServiceID, shop.ID); err == nil {
		svcBasePrice = svc.Price
		totalPrice = svc.Price
		svcMaxPets = svc.MaxPets
		if svcMaxPets < 1 {
			svcMaxPets = 1
		}
		svcPetTiers = svc.PetCountPrices
		if svc.ServiceType == "boarding" {
			bookingType = "boarding"
		}
	}

	pets, petCount, petNamePtr, petTypePtr, petSizePtr := services.NormalizeBookingPets(req.Pets, req.PetName, req.PetType, req.PetSize)

	if bookingType == "boarding" && req.CheckInDate != nil && req.CheckOutDate != nil && strings.TrimSpace(*req.CheckInDate) != "" && strings.TrimSpace(*req.CheckOutDate) != "" {
		if petCount > svcMaxPets {
			writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": fmt.Sprintf("ห้องนี้รองรับสัตว์เลี้ยงได้สูงสุด %d ตัว", svcMaxPets)})
			return
		}
		cIn := strings.TrimSpace(*req.CheckInDate)
		cOut := strings.TrimSpace(*req.CheckOutDate)
		n, err := services.ComputeBoardingNights(cIn, cOut)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": err.Error()})
			return
		}
		nights = n
		nightly := services.ResolveBoardingNightlyPrice(svcBasePrice, svcPetTiers, petCount)
		totalPrice = nightly * float64(nights)
		checkInPtr = &cIn
		checkOutPtr = &cOut
		openT := shortTimeOrDefault(shop.OpenTime, "10:00")
		closeT := shortTimeOrDefault(shop.CloseTime, "20:00")
		var err1, err2 error
		startTime, err1 = time.Parse(time.RFC3339, cIn+"T"+openT+":00+07:00")
		endTime, err2 = time.Parse(time.RFC3339, cOut+"T"+closeT+":00+07:00")
		if err1 != nil || err2 != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid check-in or check-out date"})
			return
		}
	} else {
		var err1, err2 error
		startTime, err1 = time.Parse(time.RFC3339, req.StartTime)
		endTime, err2 = time.Parse(time.RFC3339, req.EndTime)
		if err1 != nil || err2 != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid startTime or endTime"})
			return
		}
	}

	phone := strings.TrimSpace(req.CustomerPhone)
	if phone == "" {
		phone = "-"
	}
	notes := strings.TrimSpace(req.Notes)
	if notes == "" {
		notes = "โทรจอง / ลงคิวหน้าร้านโดยแอดมิน"
	}
	status := req.Status
	if status == "" {
		status = "confirmed"
	}
	depositAmount := req.DepositAmount
	if totalPrice > 0 && depositAmount > totalPrice {
		depositAmount = totalPrice
	}

	booking, err := s.Repo.CreateManualBooking(r.Context(), db.CreateBookingParams{
		ShopID:         shop.ID,
		ServiceID:      req.ServiceID,
		BranchID:       req.BranchID,
		StaffID:        req.StaffID,
		CustomerName:   strings.TrimSpace(req.CustomerName),
		CustomerPhone:  phone,
		CustomerLineID: req.CustomerLineID,
		CustomerNotes:  &notes,
		BookingType:    bookingType,
		CheckInDate:    checkInPtr,
		CheckOutDate:   checkOutPtr,
		Nights:         nights,
		PetName:        petNamePtr,
		PetType:        petTypePtr,
		PetSize:        petSizePtr,
		PetCount:       petCount,
		Pets:           pets,
		StartTime:      startTime,
		EndTime:        endTime,
		TotalPrice:     totalPrice,
		DepositAmount:  depositAmount,
		Status:         status,
	})
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}

	s.publishShopEvent("bookings", "INSERT", booking.ID, shop.ID, slug, shop.LineUserID, &booking.StartTime)
	writeJSON(w, http.StatusCreated, map[string]any{"success": true, "booking": booking})
}

func (s *Server) CreateBlockedSlot(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	var req struct {
		ServiceID *string `json:"serviceId"`
		StartTime string  `json:"startTime"`
		EndTime   string  `json:"endTime"`
		Reason    string  `json:"reason"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}

	startTime, err1 := time.Parse(time.RFC3339, req.StartTime)
	endTime, err2 := time.Parse(time.RFC3339, req.EndTime)
	if err1 != nil || err2 != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid startTime or endTime"})
		return
	}
	reason := strings.TrimSpace(req.Reason)
	if reason == "" {
		reason = "แอดมินปิดรับคิว"
	}

	slot, err := s.Repo.CreateBlockedSlot(r.Context(), shop.ID, trimOptional(req.ServiceID), startTime, endTime, reason)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}

	s.publishShopEvent("slots", "INSERT", slot.ID, shop.ID, slug, shop.LineUserID, &slot.StartTime)
	writeJSON(w, http.StatusCreated, map[string]any{"success": true, "slot": slot})
}

func (s *Server) DeleteBlockedSlot(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	slotID := chi.URLParam(r, "id")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	if err := s.Repo.DeleteBlockedSlot(r.Context(), slotID, shop.ID); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}

	s.publishShopEvent("slots", "DELETE", slotID, shop.ID, slug, shop.LineUserID, nil)
	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

func (s *Server) SaveService(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	var req struct {
		ID             *string            `json:"id"`
		Title          string             `json:"title"`
		Description    *string            `json:"description"`
		ServiceType    string             `json:"service_type"`
		RoomCount      int                `json:"room_count"`
		MaxPets        int                `json:"max_pets"`
		PetCountPrices map[string]float64 `json:"pet_count_prices"`
		DurationMin    int                `json:"duration_min"`
		Price          float64            `json:"price"`
		DepositAmount  *float64           `json:"deposit_amount"`
		IsActive       *bool              `json:"is_active"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}
	svcType := strings.ToLower(strings.TrimSpace(req.ServiceType))
	if svcType != "boarding" {
		svcType = "grooming"
	}
	roomCount := req.RoomCount
	if roomCount <= 0 {
		roomCount = 1
	}
	maxPets := 1
	normPrice := req.Price
	petCountPrices := map[string]float64{}
	dur := req.DurationMin
	if svcType == "boarding" {
		dur = 1440
		maxPets, normPrice, petCountPrices = services.NormalizePetCountPrices(req.MaxPets, req.Price, req.PetCountPrices)
	} else if dur <= 0 {
		dur = 60
	}
	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}
	var descPtr *string
	if req.Description != nil && strings.TrimSpace(*req.Description) != "" {
		v := strings.TrimSpace(*req.Description)
		descPtr = &v
	}

	if err := s.Repo.SaveService(r.Context(), req.ID, shop.ID, strings.TrimSpace(req.Title), descPtr, svcType, roomCount, maxPets, petCountPrices, dur, normPrice, req.DepositAmount, isActive); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}

	s.publishShopEvent("services", "UPSERT", "", shop.ID, slug, shop.LineUserID, nil)
	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

func (s *Server) DeleteService(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	serviceID := chi.URLParam(r, "id")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	if err := s.Repo.DeleteService(r.Context(), serviceID, shop.ID); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}

	s.publishShopEvent("services", "DELETE", serviceID, shop.ID, slug, shop.LineUserID, nil)
	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

func (s *Server) UpdateLegacyBranch(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	var req struct {
		BranchName    string  `json:"branch_name"`
		BranchAddress *string `json:"branch_address"`
		BranchPhone   *string `json:"branch_phone"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}

	if err := s.Repo.UpdateShopLegacyBranch(r.Context(), shop.ID, strings.TrimSpace(req.BranchName), req.BranchAddress, req.BranchPhone); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}

	s.publishShopEvent("shops", "UPDATE", shop.ID, shop.ID, slug, shop.LineUserID, nil)
	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

func (s *Server) UpdateShopSettings(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	var req struct {
		Name            string   `json:"name"`
		LogoURL         *string  `json:"logo_url"`
		HasLogoURL      bool     `json:"has_logo_url"`
		Phone           *string  `json:"phone"`
		PromptPayID     string   `json:"promptpay_id"`
		PromptPayName   *string  `json:"promptpay_name"`
		DefaultDeposit  *float64 `json:"default_deposit"`
		OpenTime        string   `json:"open_time"`
		CloseTime       string   `json:"close_time"`
		HasBreak        bool     `json:"has_break"`
		BreakStartTime  *string  `json:"break_start_time"`
		BreakEndTime    *string  `json:"break_end_time"`
		ClosedDays      []int    `json:"closed_days"`
		SlotIntervalMin int      `json:"slot_interval_min"`
		EnabledServices []string `json:"enabled_services"`
		LineNotifyToken *string  `json:"line_notify_token"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}

	enabledServices := normalizeEnabledServices(req.EnabledServices)
	if len(req.EnabledServices) > 0 && len(enabledServices) == 0 {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "กรุณาเลือกเปิดบริการอย่างน้อย 1 บริการ"})
		return
	}

	deposit := 100.0
	if req.DefaultDeposit != nil {
		deposit = *req.DefaultDeposit
	}
	interval := req.SlotIntervalMin
	if interval <= 0 {
		interval = 30
	}
	var bStart, bEnd *string
	if req.HasBreak && req.BreakStartTime != nil && *req.BreakStartTime != "" {
		bStart = req.BreakStartTime
	}
	if req.HasBreak && req.BreakEndTime != nil && *req.BreakEndTime != "" {
		bEnd = req.BreakEndTime
	}

	if err := s.Repo.UpdateShopSettings(r.Context(), db.UpdateShopSettingsParams{
		ShopID:          shop.ID,
		Name:            strings.TrimSpace(req.Name),
		LogoURL:         req.LogoURL,
		HasLogoURL:      req.HasLogoURL || req.LogoURL != nil,
		Phone:           req.Phone,
		PromptPayID:     strings.TrimSpace(req.PromptPayID),
		PromptPayName:   req.PromptPayName,
		DefaultDeposit:  deposit,
		OpenTime:        req.OpenTime,
		CloseTime:       req.CloseTime,
		HasBreak:        req.HasBreak,
		BreakStartTime:  bStart,
		BreakEndTime:    bEnd,
		ClosedDays:      req.ClosedDays,
		SlotIntervalMin: interval,
		EnabledServices: enabledServices,
		LineNotifyToken: req.LineNotifyToken,
	}); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}

	s.publishShopEvent("shops", "UPDATE", shop.ID, shop.ID, slug, shop.LineUserID, nil)
	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

func (s *Server) UploadLogo(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	if err := r.ParseMultipartForm(6 << 20); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "ไม่สามารถอ่านไฟล์รูปภาพได้"})
		return
	}
	file, header, err := r.FormFile("logo")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "กรุณาเลือกรูปภาพโปรไฟล์ร้าน"})
		return
	}
	defer file.Close()

	if header.Size > 5*1024*1024 {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "ขนาดรูปภาพต้องไม่เกิน 5 MB"})
		return
	}

	data, err := io.ReadAll(io.LimitReader(file, 5*1024*1024+1))
	if err != nil || len(data) == 0 {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "ไม่สามารถอ่านไฟล์รูปภาพได้"})
		return
	}

	url, _, err := s.R2.Upload(r.Context(), "logos", data, header.Filename, header.Header.Get("Content-Type"))
	if err != nil {
		slog.Error("R2 logo upload failed", "error", err, "shopId", shop.ID)
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "ไม่สามารถอัปโหลดรูปภาพไปยัง Cloudflare R2 ได้"})
		return
	}

	if err := s.Repo.UpdateShopLogoURL(r.Context(), shop.ID, url); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}

	s.publishShopEvent("shops", "UPDATE", shop.ID, shop.ID, slug, shop.LineUserID, nil)
	writeJSON(w, http.StatusOK, map[string]any{"success": true, "url": url})
}

func (s *Server) SaveBranch(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	var req struct {
		ID             *string `json:"id"`
		Name           string  `json:"name"`
		Address        *string `json:"address"`
		Phone          *string `json:"phone"`
		PromptPayID    *string `json:"promptpay_id"`
		PromptPayName  *string `json:"promptpay_name"`
		OpenTime       string  `json:"open_time"`
		CloseTime      string  `json:"close_time"`
		HasBreak       *bool   `json:"has_break"`
		BreakStartTime *string `json:"break_start_time"`
		BreakEndTime   *string `json:"break_end_time"`
		ClosedDays     []int   `json:"closed_days"`
		IsActive       *bool   `json:"is_active"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}

	openTime := req.OpenTime
	if openTime == "" {
		openTime = "10:00:00"
	}
	closeTime := req.CloseTime
	if closeTime == "" {
		closeTime = "20:00:00"
	}
	hasBreak := true
	if req.HasBreak != nil {
		hasBreak = *req.HasBreak
	}
	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}
	var bStart, bEnd *string
	if hasBreak && req.BreakStartTime != nil && *req.BreakStartTime != "" {
		bStart = req.BreakStartTime
	}
	if hasBreak && req.BreakEndTime != nil && *req.BreakEndTime != "" {
		bEnd = req.BreakEndTime
	}

	err = s.Repo.SaveBranch(r.Context(), db.SaveBranchParams{
		ID:             req.ID,
		ShopID:         shop.ID,
		Plan:           shop.Plan,
		Name:           strings.TrimSpace(req.Name),
		Address:        req.Address,
		Phone:          req.Phone,
		PromptPayID:    req.PromptPayID,
		PromptPayName:  req.PromptPayName,
		OpenTime:       openTime,
		CloseTime:      closeTime,
		HasBreak:       hasBreak,
		BreakStartTime: bStart,
		BreakEndTime:   bEnd,
		ClosedDays:     req.ClosedDays,
		IsActive:       isActive,
	})
	if err != nil {
		if errors.Is(err, db.ErrPlanLimitReached) {
			msg := strings.TrimPrefix(err.Error(), db.ErrPlanLimitReached.Error()+": ")
			writeJSON(w, http.StatusForbidden, map[string]any{"success": false, "error": msg})
			return
		}
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}

	s.publishShopEvent("branches", "UPSERT", "", shop.ID, slug, shop.LineUserID, nil)
	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

func (s *Server) DeleteBranch(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	branchID := chi.URLParam(r, "id")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	if err := s.Repo.DeleteBranch(r.Context(), branchID, shop.ID); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}

	s.publishShopEvent("branches", "DELETE", branchID, shop.ID, slug, shop.LineUserID, nil)
	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

func (s *Server) SaveStaff(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	var req struct {
		ID         *string   `json:"id"`
		BranchID   *string   `json:"branchId"`
		Name       string    `json:"name"`
		Nickname   *string   `json:"nickname"`
		RoleTitle  string    `json:"role_title"`
		AvatarURL  *string   `json:"avatar_url"`
		IsActive   *bool     `json:"is_active"`
		ServiceIDs *[]string `json:"serviceIds"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}

	roleTitle := strings.TrimSpace(req.RoleTitle)
	if roleTitle == "" {
		roleTitle = "ช่างผู้ให้บริการ"
	}
	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	staffID, err := s.Repo.SaveStaffTx(r.Context(), db.SaveStaffParams{
		ID:         req.ID,
		ShopID:     shop.ID,
		Plan:       shop.Plan,
		BranchID:   req.BranchID,
		Name:       strings.TrimSpace(req.Name),
		Nickname:   req.Nickname,
		RoleTitle:  roleTitle,
		AvatarURL:  req.AvatarURL,
		IsActive:   isActive,
		ServiceIDs: req.ServiceIDs,
	})
	if err != nil {
		if errors.Is(err, db.ErrPlanLimitReached) {
			msg := strings.TrimPrefix(err.Error(), db.ErrPlanLimitReached.Error()+": ")
			writeJSON(w, http.StatusForbidden, map[string]any{"success": false, "error": msg})
			return
		}
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}

	s.publishShopEvent("staff", "UPSERT", staffID, shop.ID, slug, shop.LineUserID, nil)
	writeJSON(w, http.StatusOK, map[string]any{"success": true, "staffId": staffID})
}

func (s *Server) DeleteStaff(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	staffID := chi.URLParam(r, "id")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	if err := s.Repo.DeleteStaff(r.Context(), staffID, shop.ID); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}

	s.publishShopEvent("staff", "DELETE", staffID, shop.ID, slug, shop.LineUserID, nil)
	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}
