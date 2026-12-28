package handlers

import (
	"errors"
	"fmt"
	"log/slog"
	"math/rand"
	"net/http"
	"regexp"
	"strings"

	"github.com/go-chi/chi/v5"
	"qflow/backend/internal/auth"
	"qflow/backend/internal/db"
	"qflow/backend/internal/services"
)

var (
	nonWordSlugRe = regexp.MustCompile(`[^\w\s-]`)
	multiDashRe   = regexp.MustCompile(`[\s_-]+`)
)

func generateSlug(name string) string {
	clean := strings.ToLower(strings.TrimSpace(name))
	clean = nonWordSlugRe.ReplaceAllString(clean, "")
	clean = multiDashRe.ReplaceAllString(clean, "-")
	clean = strings.Trim(clean, "-")
	suffix := 1000 + rand.Intn(9000)
	if clean == "" {
		return fmt.Sprintf("shop-%d", suffix)
	}
	return fmt.Sprintf("%s-%d", clean, suffix)
}

func (s *Server) ListShops(w http.ResponseWriter, r *http.Request) {
	lineUserID := strings.TrimSpace(r.URL.Query().Get("line_user_id"))
	if lineUserID == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{
			"success":   false,
			"error":     "Missing LINE User ID",
			"shops":     []any{},
			"merchants": []any{},
		})
		return
	}

	shops, err := s.Repo.ListShopsByLineUserID(r.Context(), lineUserID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{
			"success":   false,
			"error":     err.Error(),
			"shops":     []any{},
			"merchants": []any{},
		})
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"success":   true,
		"shops":     shops,
		"merchants": shops,
	})
}

func (s *Server) GetPublicShop(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	svcs, _ := s.Repo.ListServicesByShop(r.Context(), shop.ID, true)
	branches, _ := s.Repo.ListBranchesByShop(r.Context(), shop.ID, true)
	staff, _ := s.Repo.ListStaffByShop(r.Context(), shop.ID, true)

	writeJSON(w, http.StatusOK, map[string]any{
		"success":  true,
		"shop":     shop,
		"merchant": shop,
		"services": svcs,
		"branches": branches,
		"staff":    staff,
	})
}

func (s *Server) CreateShop(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Name              string   `json:"name"`
		PromptPayID       string   `json:"promptpay_id"`
		PromptPayName     string   `json:"promptpay_name"`
		DefaultDeposit    *float64 `json:"default_deposit"`
		LineUserID        string   `json:"line_user_id"`
		Phone             string   `json:"phone"`
		LogoURL           string   `json:"logo_url"`
		OpenTime          string   `json:"open_time"`
		CloseTime         string   `json:"close_time"`
		CustomSlug        string   `json:"customSlug"`
		BranchName        string   `json:"branch_name"`
		BranchAddress     string   `json:"branch_address"`
		BranchPhone       string   `json:"branch_phone"`
		BranchPromptPayID string   `json:"branch_promptpay_id"`
		BranchPromptPayNm string   `json:"branch_promptpay_name"`
		Plan              string   `json:"plan"`
		StaffName         string   `json:"staff_name"`
		StaffNickname     string   `json:"staff_nickname"`
		StaffRole         string   `json:"staff_role"`
		ServiceTitle      string   `json:"service_title"`
		ServiceDuration   int      `json:"service_duration"`
		ServicePrice      *float64 `json:"service_price"`
		EnabledServices   []string `json:"enabled_services"`
		BoardingRoomTitle string   `json:"boarding_room_title"`
		BoardingRoomCount int      `json:"boarding_room_count"`
		BoardingRoomPrice *float64 `json:"boarding_room_price"`
		BoardingRooms     []struct {
			Title          string             `json:"title"`
			RoomCount      int                `json:"room_count"`
			MaxPets        int                `json:"max_pets"`
			PetCountPrices map[string]float64 `json:"pet_count_prices"`
			Price          float64            `json:"price"`
		} `json:"boarding_rooms"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}
	if strings.TrimSpace(req.Name) == "" || strings.TrimSpace(req.PromptPayID) == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "กรุณากรอกชื่อร้านค้าและพร้อมเพย์"})
		return
	}

	slug := strings.TrimSpace(req.CustomSlug)
	if slug == "" {
		slug = generateSlug(req.Name)
	}
	branchName := strings.TrimSpace(req.BranchName)
	if branchName == "" {
		branchName = "สาขาหลัก (Main Branch)"
	}
	phone := strings.TrimSpace(req.Phone)
	if phone == "" {
		phone = strings.TrimSpace(req.PromptPayID)
	}
	branchPhone := strings.TrimSpace(req.BranchPhone)
	if branchPhone == "" {
		branchPhone = phone
	}
	ppName := strings.TrimSpace(req.PromptPayName)
	if ppName == "" {
		ppName = strings.TrimSpace(req.Name)
	}
	openTime := req.OpenTime
	if openTime == "" {
		openTime = "10:00:00"
	}
	closeTime := req.CloseTime
	if closeTime == "" {
		closeTime = "20:00:00"
	}
	deposit := 100.0
	if req.DefaultDeposit != nil {
		deposit = *req.DefaultDeposit
	}

	plan := "free"
	quota := services.FreeMonthlyQuota

	staffName := strings.TrimSpace(req.StaffName)
	if staffName == "" {
		staffName = "ช่างอาบน้ำ / พี่เลี้ยงประจำร้าน"
	}
	staffRole := strings.TrimSpace(req.StaffRole)
	if staffRole == "" {
		staffRole = "ช่างอาบน้ำ / พี่เลี้ยงสัตว์เลี้ยง"
	}
	svcTitle := strings.TrimSpace(req.ServiceTitle)
	if svcTitle == "" {
		svcTitle = "อาบน้ำ-ตัดขน / ดูแลสัตว์เลี้ยง"
	}
	svcDuration := req.ServiceDuration
	if svcDuration <= 0 {
		svcDuration = 60
	}
	svcPrice := 300.0
	if req.ServicePrice != nil {
		svcPrice = *req.ServicePrice
	}

	enabledServices := normalizeEnabledServices(req.EnabledServices)
	if len(enabledServices) == 0 {
		enabledServices = []string{"grooming"}
	}
	boardingPrice := 350.0
	if req.BoardingRoomPrice != nil {
		boardingPrice = *req.BoardingRoomPrice
	}
	boardingCount := req.BoardingRoomCount
	if boardingCount <= 0 {
		boardingCount = 5
	}
	var boardingRooms []db.BoardingRoomInput
	for _, rm := range req.BoardingRooms {
		if strings.TrimSpace(rm.Title) == "" {
			continue
		}
		maxPets, normPrice, normTiers := services.NormalizePetCountPrices(rm.MaxPets, rm.Price, rm.PetCountPrices)
		boardingRooms = append(boardingRooms, db.BoardingRoomInput{
			Title:          strings.TrimSpace(rm.Title),
			RoomCount:      rm.RoomCount,
			MaxPets:        maxPets,
			PetCountPrices: normTiers,
			Price:          normPrice,
		})
	}

	var logoPtr, lineUIDPtr, brAddrPtr, brPPIDPtr, brPPNamePtr, stNickPtr *string
	if v := strings.TrimSpace(req.LogoURL); v != "" {
		logoPtr = &v
	}
	if v := strings.TrimSpace(req.LineUserID); v != "" {
		lineUIDPtr = &v
	}
	if v := strings.TrimSpace(req.BranchAddress); v != "" {
		brAddrPtr = &v
	}
	if v := strings.TrimSpace(req.BranchPromptPayID); v != "" {
		brPPIDPtr = &v
	}
	if v := strings.TrimSpace(req.BranchPromptPayNm); v != "" {
		brPPNamePtr = &v
	}
	if v := strings.TrimSpace(req.StaffNickname); v != "" {
		stNickPtr = &v
	}

	shop, err := s.Repo.CreateShopTx(r.Context(), db.CreateShopParams{
		Name:              strings.TrimSpace(req.Name),
		Slug:              slug,
		LogoURL:           logoPtr,
		PromptPayID:       strings.TrimSpace(req.PromptPayID),
		PromptPayName:     ppName,
		DefaultDeposit:    deposit,
		LineUserID:        lineUIDPtr,
		Phone:             phone,
		OpenTime:          openTime,
		CloseTime:         closeTime,
		Plan:              plan,
		MonthlySlipQuota:  quota,
		BranchName:        branchName,
		BranchAddress:     brAddrPtr,
		BranchPhone:       branchPhone,
		BranchPromptPayID: brPPIDPtr,
		BranchPromptPayNm: brPPNamePtr,
		StaffName:         staffName,
		StaffNickname:     stNickPtr,
		StaffRole:         staffRole,
		ServiceTitle:      svcTitle,
		ServiceDuration:   svcDuration,
		ServicePrice:      svcPrice,
		EnabledServices:   enabledServices,
		BoardingRoomTitle: strings.TrimSpace(req.BoardingRoomTitle),
		BoardingRoomCount: boardingCount,
		BoardingRoomPrice: boardingPrice,
		BoardingRooms:     boardingRooms,
	})
	if err != nil {
		if errors.Is(err, db.ErrDuplicateSlug) {
			writeJSON(w, http.StatusConflict, map[string]any{"success": false, "error": "ชื่อลิงก์ร้านค้า (Slug) นี้มีผู้ใช้งานแล้ว โปรดลองใหม่อีกครั้ง"})
			return
		}
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "ไม่สามารถสร้างร้านค้าได้"})
		return
	}

	_ = auth.SetSessionCookie(w, s.Cfg, shop.Slug)
	slog.Info("New shop created", "shopId", shop.ID, "slug", shop.Slug, "plan", shop.Plan)
	s.publishShopEvent("shops", "INSERT", shop.ID, shop.ID, shop.Slug, shop.LineUserID, nil)

	writeJSON(w, http.StatusCreated, map[string]any{
		"success":  true,
		"merchant": shop,
		"shop":     shop,
	})
}

func (s *Server) DeleteShop(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	shop, _ := s.Repo.GetShopBySlug(r.Context(), slug)

	shopID, err := s.Repo.DeleteShopBySlug(r.Context(), slug)
	if err != nil {
		if errors.Is(err, db.ErrNotFound) {
			writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
			return
		}
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": err.Error()})
		return
	}

	auth.ClearSessionCookie(w, s.Cfg, slug)
	slog.Info("Shop deleted successfully", "shopId", shopID, "slug", slug)
	s.publishShopEvent("shops", "DELETE", shopID, shopID, slug, shop.LineUserID, nil)

	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

func normalizeEnabledServices(list []string) []string {
	seen := map[string]bool{}
	out := make([]string, 0, 2)
	for _, s := range list {
		v := strings.ToLower(strings.TrimSpace(s))
		if (v == "grooming" || v == "boarding") && !seen[v] {
			seen[v] = true
			out = append(out, v)
		}
	}
	return out
}
