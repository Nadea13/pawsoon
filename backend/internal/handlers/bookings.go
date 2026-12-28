package handlers

import (
	"encoding/json"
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

func (s *Server) CreateBooking(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	var req struct {
		ServiceID      string  `json:"serviceId"`
		BranchID       *string `json:"branchId"`
		StaffID        *string `json:"staffId"`
		StartTime      string  `json:"startTime"`
		EndTime        string  `json:"endTime"`
		CustomerName   string  `json:"customerName"`
		CustomerPhone  string  `json:"customerPhone"`
		CustomerLineID *string `json:"customerLineId"`
		CustomerNotes  *string `json:"customerNotes"`
		BookingType    string  `json:"bookingType"`
		CheckInDate    *string `json:"checkInDate"`
		CheckOutDate   *string `json:"checkOutDate"`
		PetName        *string             `json:"petName"`
		PetType        *string             `json:"petType"`
		PetSize        *string             `json:"petSize"`
		Pets           []models.BookingPet `json:"pets"`
		TurnstileToken string              `json:"turnstileToken"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}

	turnstile := services.VerifyTurnstile(r.Context(), s.Cfg.TurnstileSecretKey, req.TurnstileToken, cleanClientIP(r))
	if !turnstile.Success {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": turnstile.Error})
		return
	}

	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบข้อมูลร้านค้า"})
		return
	}

	svc, err := s.Repo.GetServiceByID(r.Context(), req.ServiceID, shop.ID)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบบริการที่เลือก"})
		return
	}

	bookingType := "grooming"
	if svc.ServiceType == "boarding" || strings.ToLower(strings.TrimSpace(req.BookingType)) == "boarding" {
		bookingType = "boarding"
	}

	var startTime, endTime time.Time
	var checkInPtr, checkOutPtr *string
	nights := 1
	totalPrice := svc.Price
	pets, petCount, petNamePtr, petTypePtr, petSizePtr := services.NormalizeBookingPets(req.Pets, req.PetName, req.PetType, req.PetSize)

	if bookingType == "boarding" {
		if req.CheckInDate == nil || req.CheckOutDate == nil || strings.TrimSpace(*req.CheckInDate) == "" || strings.TrimSpace(*req.CheckOutDate) == "" {
			writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "กรุณาเลือกวันเช็คอินและเช็คเอาท์"})
			return
		}
		maxPets := svc.MaxPets
		if maxPets < 1 {
			maxPets = 1
		}
		if petCount > maxPets {
			writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": fmt.Sprintf("ห้องนี้รองรับสัตว์เลี้ยงได้สูงสุด %d ตัว", maxPets)})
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
		nightly := services.ResolveBoardingNightlyPrice(svc.Price, svc.PetCountPrices, petCount)
		totalPrice = nightly * float64(nights)
		checkInPtr = &cIn
		checkOutPtr = &cOut

		openT := shortTimeOrDefault(shop.OpenTime, "10:00")
		closeT := shortTimeOrDefault(shop.CloseTime, "20:00")
		var err1, err2 error
		startTime, err1 = time.Parse(time.RFC3339, fmt.Sprintf("%sT%s:00+07:00", cIn, openT))
		endTime, err2 = time.Parse(time.RFC3339, fmt.Sprintf("%sT%s:00+07:00", cOut, closeT))
		if err1 != nil || err2 != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "รูปแบบวันที่ไม่ถูกต้อง"})
			return
		}
	} else {
		var err1, err2 error
		startTime, err1 = time.Parse(time.RFC3339, req.StartTime)
		endTime, err2 = time.Parse(time.RFC3339, req.EndTime)
		if err1 != nil || err2 != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "รูปแบบเวลาไม่ถูกต้อง"})
			return
		}
	}

	depositAmount := shop.DefaultDeposit
	if svc.DepositAmount != nil {
		depositAmount = *svc.DepositAmount
	}
	if totalPrice > 0 && depositAmount > totalPrice {
		depositAmount = totalPrice
	}
	isZeroDeposit := depositAmount <= 0
	initialStatus := "pending_payment"
	if isZeroDeposit {
		initialStatus = "confirmed"
	}

	linePtr := trimOptional(req.CustomerLineID)
	notesPtr := trimOptional(req.CustomerNotes)

	booking, err := s.Repo.CreateBookingTx(r.Context(), db.CreateBookingParams{
		ShopID:         shop.ID,
		ServiceID:      svc.ID,
		BranchID:       req.BranchID,
		StaffID:        req.StaffID,
		CustomerName:   strings.TrimSpace(req.CustomerName),
		CustomerPhone:  strings.TrimSpace(req.CustomerPhone),
		CustomerLineID: linePtr,
		CustomerNotes:  notesPtr,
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
		Status:         initialStatus,
	})
	if err != nil {
		if errors.Is(err, db.ErrSlotUnavailable) {
			msg := strings.TrimPrefix(err.Error(), db.ErrSlotUnavailable.Error()+": ")
			writeJSON(w, http.StatusConflict, map[string]any{"success": false, "error": msg})
			return
		}
		slog.Error("Failed to create booking", "error", err, "shopId", shop.ID, "serviceId", svc.ID)
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "เกิดข้อผิดพลาดในการสร้างคำขอจองคิว"})
		return
	}

	slog.Info("Booking created", "bookingId", booking.ID, "shopId", shop.ID, "slug", shop.Slug, "status", initialStatus)
	s.publishShopEvent("bookings", "INSERT", booking.ID, shop.ID, shop.Slug, shop.LineUserID, &booking.StartTime)

	if isZeroDeposit {
		go s.Line.SendBookingNotification(r.Context(), booking, shop, svc)
	}

	writeJSON(w, http.StatusCreated, map[string]any{
		"success":      true,
		"bookingId":    booking.ID,
		"merchantSlug": shop.Slug,
		"isConfirmed":  isZeroDeposit,
	})
}

func (s *Server) GetBooking(w http.ResponseWriter, r *http.Request) {
	bookingID := chi.URLParam(r, "id")
	booking, err := s.Repo.GetBookingWithRelations(r.Context(), bookingID)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบรายการจองนี้"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"success": true,
		"booking": booking,
	})
}

func (s *Server) VerifySlipAndConfirm(w http.ResponseWriter, r *http.Request) {
	bookingID := chi.URLParam(r, "id")

	booking, err := s.Repo.GetBookingWithRelations(r.Context(), bookingID)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบรายการจองนี้"})
		return
	}

	if booking.Status == "confirmed" {
		writeJSON(w, http.StatusOK, map[string]any{"success": true, "message": "คิวนี้ได้รับการยืนยันเรียบร้อยแล้ว"})
		return
	}
	if booking.Status == "cancelled" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "รายการจองนี้ถูกยกเลิกเนื่องจากเกินเวลา 10 นาทีแล้ว กรุณาทำรายการจองใหม่"})
		return
	}

	if booking.Status == "pending_payment" && time.Since(booking.CreatedAt) > 10*time.Minute {
		_ = s.Repo.ExpireBookingIfPending(r.Context(), bookingID)
		if booking.Shop != nil {
			s.publishShopEvent("bookings", "UPDATE", booking.ID, booking.ShopID, booking.Shop.Slug, booking.Shop.LineUserID, &booking.StartTime)
		}
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "หมดเวลาชำระเงินมัดจำ (เกิน 10 นาที) คิวจองนี้ถูกยกเลิกแล้ว กรุณาทำการจองใหม่"})
		return
	}

	rawMap := map[string]any{}
	if len(booking.SlipRawData) > 0 {
		_ = json.Unmarshal(booking.SlipRawData, &rawMap)
	}
	attemptCount := 0
	if v, ok := rawMap["_verify_attempts"].(float64); ok {
		attemptCount = int(v)
	}
	if attemptCount >= 5 {
		writeJSON(w, http.StatusTooManyRequests, map[string]any{
			"success": false,
			"error":   "คุณส่งตรวจสอบสลิปเกินจำนวนครั้งที่กำหนด (5 ครั้ง) กรุณาติดต่อทางร้านโดยตรงเพื่อยืนยันคิว",
		})
		return
	}

	if err := r.ParseMultipartForm(10 << 20); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "ไม่สามารถอ่านไฟล์ที่อัปโหลดได้"})
		return
	}
	file, header, err := r.FormFile("slip")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "กรุณาเลือกไฟล์สลิปการโอนเงิน"})
		return
	}
	defer file.Close()

	fileBytes, err := io.ReadAll(io.LimitReader(file, 10<<20))
	if err != nil || len(fileBytes) == 0 {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "ไฟล์สลิปว่างเปล่า"})
		return
	}

	var slipPublicURL *string
	if s.R2.IsConfigured() {
		ct := header.Header.Get("Content-Type")
		if uploadedURL, _, err := s.R2.Upload(r.Context(), "slips", fileBytes, header.Filename, ct); err == nil && uploadedURL != "" {
			slipPublicURL = &uploadedURL
		} else if err != nil {
			slog.Warn("R2 slip upload failed", "error", err, "bookingId", booking.ID)
		}
	}

	currentMonth := services.CurrentBangkokMonth(time.Now())
	var decision services.VerificationDecision
	if booking.Shop != nil {
		decision = services.ResolveVerificationMode(*booking.Shop, currentMonth)
	} else {
		decision = services.VerificationDecision{Mode: services.ModeAutoMonthly}
	}

	if decision.Mode == services.ModeManualOnly {
		_ = s.Repo.SaveManualSlipPending(r.Context(), booking.ID, slipPublicURL)
		if booking.Shop != nil {
			s.publishShopEvent("bookings", "UPDATE", booking.ID, booking.ShopID, booking.Shop.Slug, booking.Shop.LineUserID, &booking.StartTime)
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"success":      true,
			"manualReview": true,
			"message":      "ส่งสลิปเรียบร้อยแล้ว รอทางร้านตรวจสอบและยืนยันคิว",
		})
		return
	}

	targetPromptPay := ""
	if booking.Branch != nil && booking.Branch.PromptPayID != nil && *booking.Branch.PromptPayID != "" {
		targetPromptPay = *booking.Branch.PromptPayID
	} else if booking.Shop != nil {
		targetPromptPay = booking.Shop.PromptPayID
	}

	ver := services.VerifySlipWithSlipOK(r.Context(), s.Cfg.SlipOKAPIKey, s.Cfg.SlipOKBranchID, fileBytes, booking.DepositAmount, targetPromptPay)
	if !ver.Success {
		rawMap["_verify_attempts"] = attemptCount + 1
		rawMap["_last_error"] = ver.Message
		updatedRaw, _ := json.Marshal(rawMap)
		_ = s.Repo.RecordSlipAttempt(r.Context(), booking.ID, updatedRaw)
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": ver.Message})
		return
	}

	if err := s.Repo.ConfirmBookingWithSlipTx(r.Context(), booking.ID, booking.ShopID, slipPublicURL, ver.TransRef, ver.RawResponse, decision.Mode, currentMonth); err != nil {
		if errors.Is(err, db.ErrDuplicateSlipRef) {
			writeJSON(w, http.StatusConflict, map[string]any{"success": false, "error": "สลิปนี้ถูกใช้ยืนยันการจองในระบบแล้ว ไม่สามารถใช้ซ้ำได้ (ป้องกันสลิปวน)"})
			return
		}
		slog.Error("Failed to confirm booking", "bookingId", booking.ID, "error", err)
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "เกิดข้อผิดพลาดในการบันทึกการยืนยันคิว"})
		return
	}

	booking.Status = "confirmed"
	booking.SlipURL = slipPublicURL
	if ver.TransRef != "" {
		ref := ver.TransRef
		booking.SlipTransRef = &ref
	}

	if booking.Shop != nil {
		s.publishShopEvent("bookings", "UPDATE", booking.ID, booking.ShopID, booking.Shop.Slug, booking.Shop.LineUserID, &booking.StartTime)
		if decision.ShouldSendLowBalanceAlert {
			_ = s.Repo.MarkLowBalanceAlertSent(r.Context(), booking.ShopID, currentMonth)
			shopAlertCopy := *booking.Shop
			rem := decision.RemainingTotalAfter
			go s.Line.SendLowBalanceAlert(r.Context(), shopAlertCopy, rem)
		}
		if booking.Service != nil {
			shopCopy := *booking.Shop
			svcCopy := *booking.Service
			bookingCopy := booking
			go s.Line.SendBookingNotification(r.Context(), bookingCopy, shopCopy, svcCopy)
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"success":  true,
		"message":  ver.Message,
		"transRef": ver.TransRef,
	})
}

func (s *Server) ExpireBooking(w http.ResponseWriter, r *http.Request) {
	bookingID := chi.URLParam(r, "id")
	booking, err := s.Repo.GetBookingWithRelations(r.Context(), bookingID)
	if err == nil && booking.Status == "pending_payment" {
		_ = s.Repo.ExpireBookingIfPending(r.Context(), bookingID)
		slog.Info("Booking expired and cancelled", "bookingId", bookingID)
		if booking.Shop != nil {
			s.publishShopEvent("bookings", "UPDATE", booking.ID, booking.ShopID, booking.Shop.Slug, booking.Shop.LineUserID, &booking.StartTime)
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

func (s *Server) SearchBookings(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบข้อมูลร้านค้านี้"})
		return
	}

	query := strings.TrimPrefix(strings.TrimSpace(r.URL.Query().Get("q")), "#")
	if query == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "กรุณากรอกเบอร์โทรศัพท์หรือรหัสคิว"})
		return
	}

	bookings, err := s.Repo.SearchBookings(r.Context(), shop.ID, query)
	if err != nil {
		slog.Error("SearchBookings error", "error", err, "query", query)
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "เกิดข้อผิดพลาดในการค้นหาคิว"})
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"success":  true,
		"bookings": bookings,
	})
}

func (s *Server) ViewSlip(w http.ResponseWriter, r *http.Request) {
	key := strings.TrimSpace(r.URL.Query().Get("key"))
	if key == "" {
		http.Error(w, "Missing key parameter", http.StatusBadRequest)
		return
	}

	data, contentType, err := s.R2.GetObject(r.Context(), key)
	if err != nil {
		http.Error(w, fmt.Sprintf("Slip image not found: %v", err), http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

func trimOptional(p *string) *string {
	if p == nil {
		return nil
	}
	v := strings.TrimSpace(*p)
	if v == "" {
		return nil
	}
	return &v
}

func shortTimeOrDefault(t, fallback string) string {
	t = strings.TrimSpace(t)
	if len(t) >= 5 {
		return t[:5]
	}
	return fallback
}
