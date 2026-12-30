package db

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"pawsoon/backend/internal/models"
	"pawsoon/backend/internal/services"
)

var (
	ErrNotFound         = errors.New("not found")
	ErrSlotUnavailable  = errors.New("slot unavailable")
	ErrDuplicateSlipRef = errors.New("duplicate slip reference")
	ErrDuplicateSlug    = errors.New("duplicate slug")
	ErrPlanLimitReached = errors.New("plan limit reached")
)

type Repository struct {
	pool *pgxpool.Pool
}

func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

func (r *Repository) Ping(ctx context.Context) error {
	return r.pool.Ping(ctx)
}

const shopSelectCols = `
	id::text, slug, name, logo_url, phone, promptpay_id, promptpay_name,
	default_deposit::float8, open_time::text, close_time::text,
	COALESCE(has_break, true), break_start_time::text, break_end_time::text,
	COALESCE(closed_days, '{}'::int[]), branch_name, branch_address, branch_phone,
	slot_interval_min, COALESCE(enabled_services, ARRAY['grooming']::text[]), line_user_id, line_notify_token, COALESCE(admin_pin, '1234'),
	COALESCE(plan, 'free'), COALESCE(subscription_status, 'active'),
	stripe_customer_id, stripe_subscription_id,
	COALESCE(monthly_slip_quota, 30), COALESCE(used_slips_this_month, 0),
	COALESCE(credit_balance, 0), COALESCE(grace_used_this_month, 0),
	COALESCE(quota_month, to_char(now() AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM')), low_balance_alert_month,
	current_period_end, is_active, created_at, updated_at
`

func scanShop(row pgx.Row) (models.Shop, error) {
	var s models.Shop
	err := row.Scan(
		&s.ID, &s.Slug, &s.Name, &s.LogoURL, &s.Phone, &s.PromptPayID, &s.PromptPayName,
		&s.DefaultDeposit, &s.OpenTime, &s.CloseTime,
		&s.HasBreak, &s.BreakStartTime, &s.BreakEndTime,
		&s.ClosedDays, &s.BranchName, &s.BranchAddress, &s.BranchPhone,
		&s.SlotIntervalMin, &s.EnabledServices, &s.LineUserID, &s.LineNotifyToken, &s.AdminPIN,
		&s.Plan, &s.SubscriptionStatus,
		&s.StripeCustomerID, &s.StripeSubID,
		&s.MonthlySlipQuota, &s.UsedSlipsThisMonth,
		&s.CreditBalance, &s.GraceUsedThisMonth, &s.QuotaMonth, &s.LowBalanceAlertMonth,
		&s.CurrentPeriodEnd, &s.IsActive, &s.CreatedAt, &s.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return s, ErrNotFound
	}
	return s, err
}

func (r *Repository) GetShopBySlug(ctx context.Context, slug string) (models.Shop, error) {
	q := `SELECT ` + shopSelectCols + ` FROM public.shops WHERE slug = $1 LIMIT 1`
	return scanShop(r.pool.QueryRow(ctx, q, slug))
}

func (r *Repository) GetShopByID(ctx context.Context, id string) (models.Shop, error) {
	q := `SELECT ` + shopSelectCols + ` FROM public.shops WHERE id = $1::uuid LIMIT 1`
	return scanShop(r.pool.QueryRow(ctx, q, id))
}

func (r *Repository) GetLatestShop(ctx context.Context) (models.Shop, error) {
	q := `SELECT ` + shopSelectCols + ` FROM public.shops ORDER BY created_at DESC LIMIT 1`
	return scanShop(r.pool.QueryRow(ctx, q))
}

func (r *Repository) ListShopsByLineUserID(ctx context.Context, lineUserID string) ([]models.Shop, error) {
	q := `SELECT ` + shopSelectCols + ` FROM public.shops WHERE line_user_id = $1 ORDER BY created_at DESC`
	rows, err := r.pool.Query(ctx, q, lineUserID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	shops := make([]models.Shop, 0)
	for rows.Next() {
		s, err := scanShop(rows)
		if err != nil {
			return nil, err
		}
		shops = append(shops, s)
	}
	return shops, rows.Err()
}

func (r *Repository) LinkShopLineUserID(ctx context.Context, shopID, lineUserID string) error {
	_, err := r.pool.Exec(ctx, `UPDATE public.shops SET line_user_id = $1, updated_at = now() WHERE id = $2::uuid`, lineUserID, shopID)
	return err
}

type BoardingRoomInput struct {
	Title          string
	RoomCount      int
	MaxPets        int
	PetCountPrices map[string]float64
	Price          float64
}

type CreateShopParams struct {
	Name              string
	Slug              string
	LogoURL           *string
	PromptPayID       string
	PromptPayName     string
	DefaultDeposit    float64
	LineUserID        *string
	Phone             string
	OpenTime          string
	CloseTime         string
	Plan              string
	MonthlySlipQuota  int
	BranchName        string
	BranchAddress     *string
	BranchPhone       string
	BranchPromptPayID *string
	BranchPromptPayNm *string
	StaffName         string
	StaffNickname     *string
	StaffRole         string
	ServiceTitle      string
	ServiceDuration   int
	ServicePrice      float64
	EnabledServices   []string
	BoardingRoomTitle string
	BoardingRoomCount int
	BoardingRoomPrice float64
	BoardingRooms     []BoardingRoomInput
}

func hasService(list []string, target string) bool {
	for _, s := range list {
		if s == target {
			return true
		}
	}
	return false
}

func (r *Repository) CreateShopTx(ctx context.Context, p CreateShopParams) (models.Shop, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return models.Shop{}, err
	}
	defer tx.Rollback(ctx)

	plan := p.Plan
	if plan == "" || plan == "basic" {
		plan = "free"
	}
	quota := p.MonthlySlipQuota
	if quota <= 0 {
		quota = services.FreeMonthlyQuota
	}
	enabled := p.EnabledServices
	if len(enabled) == 0 {
		enabled = []string{"grooming"}
	}

	qShop := `
		INSERT INTO public.shops (
			name, slug, logo_url, promptpay_id, promptpay_name, default_deposit,
			line_user_id, phone, open_time, close_time, slot_interval_min, enabled_services,
			is_active, plan, subscription_status, monthly_slip_quota
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::time, $10::time, 30, $11, true, $12, 'active', $13)
		RETURNING ` + shopSelectCols

	shop, err := scanShop(tx.QueryRow(ctx, qShop,
		p.Name, p.Slug, p.LogoURL, p.PromptPayID, p.PromptPayName, p.DefaultDeposit,
		p.LineUserID, p.Phone, p.OpenTime, p.CloseTime, enabled, plan, quota,
	))
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return models.Shop{}, ErrDuplicateSlug
		}
		return models.Shop{}, err
	}

	var branchID string
	err = tx.QueryRow(ctx, `
		INSERT INTO public.branches (
			shop_id, name, address, phone, promptpay_id, promptpay_name, open_time, close_time, is_active
		) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7::time, $8::time, true)
		RETURNING id::text
	`, shop.ID, p.BranchName, p.BranchAddress, p.BranchPhone, p.BranchPromptPayID, p.BranchPromptPayNm, p.OpenTime, p.CloseTime).Scan(&branchID)
	if err != nil {
		return models.Shop{}, err
	}

	if hasService(enabled, "grooming") {
		var staffID string
		err = tx.QueryRow(ctx, `
			INSERT INTO public.staff (
				shop_id, branch_id, name, nickname, role_title, is_active
			) VALUES ($1::uuid, $2::uuid, $3, $4, $5, true)
			RETURNING id::text
		`, shop.ID, branchID, p.StaffName, p.StaffNickname, p.StaffRole).Scan(&staffID)
		if err != nil {
			return models.Shop{}, err
		}

		var serviceID string
		err = tx.QueryRow(ctx, `
			INSERT INTO public.services (
				shop_id, title, service_type, room_count, duration_min, price, deposit_amount, is_active, sort_order
			) VALUES ($1::uuid, $2, 'grooming', 1, $3, $4, $5, true, 1)
			RETURNING id::text
		`, shop.ID, p.ServiceTitle, p.ServiceDuration, p.ServicePrice, p.DefaultDeposit).Scan(&serviceID)
		if err != nil {
			return models.Shop{}, err
		}

		if _, err = tx.Exec(ctx, `
			INSERT INTO public.staff_services (staff_id, service_id)
			VALUES ($1::uuid, $2::uuid) ON CONFLICT DO NOTHING
		`, staffID, serviceID); err != nil {
			return models.Shop{}, err
		}
	}

	if hasService(enabled, "boarding") {
		roomsToCreate := p.BoardingRooms
		if len(roomsToCreate) == 0 {
			roomsToCreate = []BoardingRoomInput{{
				Title:     p.BoardingRoomTitle,
				RoomCount: p.BoardingRoomCount,
				Price:     p.BoardingRoomPrice,
			}}
		}
		for i, rm := range roomsToCreate {
			roomTitle := strings.TrimSpace(rm.Title)
			if roomTitle == "" {
				roomTitle = "ห้องพักมาตรฐาน (Standard)"
			}
			roomCount := rm.RoomCount
			if roomCount <= 0 {
				roomCount = 5
			}
			roomPrice := rm.Price
			if roomPrice < 0 {
				roomPrice = 0
			}
			maxPets, normBasePrice, normTiers := services.NormalizePetCountPrices(rm.MaxPets, roomPrice, rm.PetCountPrices)
			tierJSON, _ := json.Marshal(normTiers)
			if _, err = tx.Exec(ctx, `
				INSERT INTO public.services (
					shop_id, title, service_type, room_count, max_pets, pet_count_prices, duration_min, price, deposit_amount, is_active, sort_order
				) VALUES ($1::uuid, $2, 'boarding', $3, $4, $5::jsonb, 1440, $6, $7, true, $8)
			`, shop.ID, roomTitle, roomCount, maxPets, tierJSON, normBasePrice, p.DefaultDeposit, 2+i); err != nil {
				return models.Shop{}, err
			}
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return models.Shop{}, err
	}
	return shop, nil
}

func (r *Repository) DeleteShopBySlug(ctx context.Context, slug string) (string, error) {
	var shopID string
	err := r.pool.QueryRow(ctx, `DELETE FROM public.shops WHERE slug = $1 RETURNING id::text`, slug).Scan(&shopID)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	}
	return shopID, err
}

const branchSelectCols = `
	id::text, shop_id::text, name, address, phone, promptpay_id, promptpay_name,
	open_time::text, close_time::text, COALESCE(has_break, true),
	break_start_time::text, break_end_time::text,
	COALESCE(closed_days, '{}'::int[]), is_active, created_at, updated_at
`

func scanBranch(row pgx.Row) (models.Branch, error) {
	var b models.Branch
	err := row.Scan(
		&b.ID, &b.ShopID, &b.Name, &b.Address, &b.Phone, &b.PromptPayID, &b.PromptPayName,
		&b.OpenTime, &b.CloseTime, &b.HasBreak,
		&b.BreakStartTime, &b.BreakEndTime,
		&b.ClosedDays, &b.IsActive, &b.CreatedAt, &b.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return b, ErrNotFound
	}
	return b, err
}

func (r *Repository) GetBranchByID(ctx context.Context, id string) (models.Branch, error) {
	q := `SELECT ` + branchSelectCols + ` FROM public.branches WHERE id = $1::uuid LIMIT 1`
	return scanBranch(r.pool.QueryRow(ctx, q, id))
}

func (r *Repository) ListBranchesByShop(ctx context.Context, shopID string, activeOnly bool) ([]models.Branch, error) {
	q := `SELECT ` + branchSelectCols + ` FROM public.branches WHERE shop_id = $1::uuid`
	if activeOnly {
		q += ` AND is_active = true`
	}
	q += ` ORDER BY created_at ASC`
	rows, err := r.pool.Query(ctx, q, shopID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.Branch, 0)
	for rows.Next() {
		b, err := scanBranch(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

const serviceSelectCols = `
	id::text, shop_id::text, title, description, COALESCE(service_type, 'grooming'), COALESCE(room_count, 1),
	COALESCE(max_pets, 1), COALESCE(pet_count_prices, '{}'::jsonb), duration_min,
	price::float8, deposit_amount::float8, is_active, sort_order, created_at, updated_at
`

func scanService(row pgx.Row) (models.Service, error) {
	var s models.Service
	var tierBytes []byte
	err := row.Scan(
		&s.ID, &s.ShopID, &s.Title, &s.Description, &s.ServiceType, &s.RoomCount,
		&s.MaxPets, &tierBytes, &s.DurationMin,
		&s.Price, &s.DepositAmount, &s.IsActive, &s.SortOrder, &s.CreatedAt, &s.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return s, ErrNotFound
	}
	if err == nil {
		s.PetCountPrices = map[string]float64{}
		if len(tierBytes) > 0 {
			_ = json.Unmarshal(tierBytes, &s.PetCountPrices)
		}
		if s.MaxPets < 1 {
			s.MaxPets = 1
		}
	}
	return s, err
}

func (r *Repository) GetServiceByID(ctx context.Context, serviceID, shopID string) (models.Service, error) {
	q := `SELECT ` + serviceSelectCols + ` FROM public.services WHERE id = $1::uuid AND shop_id = $2::uuid LIMIT 1`
	return scanService(r.pool.QueryRow(ctx, q, serviceID, shopID))
}

func (r *Repository) ListServicesByShop(ctx context.Context, shopID string, activeOnly bool) ([]models.Service, error) {
	q := `SELECT ` + serviceSelectCols + ` FROM public.services WHERE shop_id = $1::uuid`
	if activeOnly {
		q += ` AND is_active = true`
	}
	q += ` ORDER BY sort_order ASC, created_at ASC`
	rows, err := r.pool.Query(ctx, q, shopID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.Service, 0)
	for rows.Next() {
		s, err := scanService(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

func (r *Repository) ListStaffByShop(ctx context.Context, shopID string, activeOnly bool) ([]models.Staff, error) {
	q := `
		SELECT id::text, shop_id::text, branch_id::text, name, nickname, role_title, avatar_url, is_active, created_at, updated_at
		FROM public.staff
		WHERE shop_id = $1::uuid
	`
	if activeOnly {
		q += ` AND is_active = true`
	}
	q += ` ORDER BY created_at ASC`

	rows, err := r.pool.Query(ctx, q, shopID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	staffList := make([]models.Staff, 0)
	var staffIDs []string
	for rows.Next() {
		var st models.Staff
		if err := rows.Scan(
			&st.ID, &st.ShopID, &st.BranchID, &st.Name, &st.Nickname,
			&st.RoleTitle, &st.AvatarURL, &st.IsActive, &st.CreatedAt, &st.UpdatedAt,
		); err != nil {
			return nil, err
		}
		staffList = append(staffList, st)
		staffIDs = append(staffIDs, st.ID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	if len(staffIDs) == 0 {
		return staffList, nil
	}

	ssRows, err := r.pool.Query(ctx, `
		SELECT id::text, staff_id::text, service_id::text, price_override::float8, duration_override, created_at
		FROM public.staff_services
		WHERE staff_id = ANY($1::uuid[])
	`, staffIDs)
	if err != nil {
		return nil, err
	}
	defer ssRows.Close()

	byStaff := make(map[string][]models.StaffService)
	for ssRows.Next() {
		var ss models.StaffService
		if err := ssRows.Scan(&ss.ID, &ss.StaffID, &ss.ServiceID, &ss.PriceOverride, &ss.DurationOverride, &ss.CreatedAt); err != nil {
			return nil, err
		}
		byStaff[ss.StaffID] = append(byStaff[ss.StaffID], ss)
	}
	if err := ssRows.Err(); err != nil {
		return nil, err
	}

	for i := range staffList {
		staffList[i].StaffServices = byStaff[staffList[i].ID]
	}
	return staffList, nil
}

func (r *Repository) ListActiveStaffForBranch(ctx context.Context, shopID string, branchID *string) ([]models.Staff, error) {
	q := `
		SELECT id::text, shop_id::text, branch_id::text, name, nickname, role_title, avatar_url, is_active, created_at, updated_at
		FROM public.staff
		WHERE shop_id = $1::uuid AND is_active = true
	`
	args := []any{shopID}
	if branchID != nil && *branchID != "" {
		q += ` AND (branch_id = $2::uuid OR branch_id IS NULL)`
		args = append(args, *branchID)
	}
	q += ` ORDER BY created_at ASC`

	rows, err := r.pool.Query(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.Staff, 0)
	for rows.Next() {
		var st models.Staff
		if err := rows.Scan(
			&st.ID, &st.ShopID, &st.BranchID, &st.Name, &st.Nickname,
			&st.RoleTitle, &st.AvatarURL, &st.IsActive, &st.CreatedAt, &st.UpdatedAt,
		); err != nil {
			return nil, err
		}
		out = append(out, st)
	}
	return out, rows.Err()
}

func (r *Repository) ListSlotsByRange(ctx context.Context, shopID string, start, end time.Time) ([]models.Slot, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id::text, shop_id::text, service_id::text, start_time, end_time, reason, is_blocked, created_at
		FROM public.slots
		WHERE shop_id = $1::uuid AND service_id IS NULL AND start_time >= $2 AND start_time <= $3
		ORDER BY start_time ASC
	`, shopID, start, end)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.Slot, 0)
	for rows.Next() {
		var sl models.Slot
		if err := rows.Scan(&sl.ID, &sl.ShopID, &sl.ServiceID, &sl.StartTime, &sl.EndTime, &sl.Reason, &sl.IsBlocked, &sl.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, sl)
	}
	return out, rows.Err()
}

func (r *Repository) ListAllSlotsByShop(ctx context.Context, shopID string) ([]models.Slot, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id::text, shop_id::text, service_id::text, start_time, end_time, reason, is_blocked, created_at
		FROM public.slots
		WHERE shop_id = $1::uuid
		ORDER BY start_time ASC
	`, shopID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.Slot, 0)
	for rows.Next() {
		var sl models.Slot
		if err := rows.Scan(&sl.ID, &sl.ShopID, &sl.ServiceID, &sl.StartTime, &sl.EndTime, &sl.Reason, &sl.IsBlocked, &sl.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, sl)
	}
	return out, rows.Err()
}

const bookingSelectCols = `
	id::text, shop_id::text, service_id::text, branch_id::text, staff_id::text,
	customer_name, COALESCE(customer_phone, ''), customer_line_id, customer_notes,
	COALESCE(booking_type, 'grooming'), check_in_date::text, check_out_date::text, COALESCE(nights, 1),
	pet_name, pet_type, pet_size, COALESCE(pet_count, 1), COALESCE(pets, '[]'::jsonb),
	start_time, end_time, total_price::float8, deposit_amount::float8, status::text,
	slip_url, slip_trans_ref, slip_verified_at, slip_raw_data, created_at, updated_at
`

func scanBooking(row pgx.Row) (models.Booking, error) {
	var b models.Booking
	var petsBytes []byte
	err := row.Scan(
		&b.ID, &b.ShopID, &b.ServiceID, &b.BranchID, &b.StaffID,
		&b.CustomerName, &b.CustomerPhone, &b.CustomerLineID, &b.CustomerNotes,
		&b.BookingType, &b.CheckInDate, &b.CheckOutDate, &b.Nights,
		&b.PetName, &b.PetType, &b.PetSize, &b.PetCount, &petsBytes,
		&b.StartTime, &b.EndTime, &b.TotalPrice, &b.DepositAmount, &b.Status,
		&b.SlipURL, &b.SlipTransRef, &b.SlipVerifiedAt, &b.SlipRawData, &b.CreatedAt, &b.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return b, ErrNotFound
	}
	if err == nil {
		b.Pets = []models.BookingPet{}
		if len(petsBytes) > 0 {
			_ = json.Unmarshal(petsBytes, &b.Pets)
		}
		if b.PetCount < 1 {
			b.PetCount = 1
		}
	}
	return b, err
}

func (r *Repository) ListBookingsForSlotCheck(ctx context.Context, shopID string, branchID *string, start, end time.Time) ([]models.Booking, error) {
	q := `
		SELECT ` + bookingSelectCols + `
		FROM public.bookings
		WHERE shop_id = $1::uuid AND status <> 'cancelled' AND COALESCE(booking_type, 'grooming') = 'grooming' AND start_time >= $2 AND start_time <= $3
	`
	args := []any{shopID, start, end}
	if branchID != nil && *branchID != "" {
		q += ` AND branch_id = $4::uuid`
		args = append(args, *branchID)
	}

	rows, err := r.pool.Query(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.Booking, 0)
	for rows.Next() {
		b, err := scanBooking(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

type CreateBookingParams struct {
	ShopID         string
	ServiceID      string
	BranchID       *string
	StaffID        *string
	CustomerName   string
	CustomerPhone  string
	CustomerLineID *string
	CustomerNotes  *string
	BookingType    string
	CheckInDate    *string
	CheckOutDate   *string
	Nights         int
	PetName        *string
	PetType        *string
	PetSize        *string
	PetCount       int
	Pets           []models.BookingPet
	StartTime      time.Time
	EndTime        time.Time
	TotalPrice     float64
	DepositAmount  float64
	Status         string
}

func (r *Repository) CreateBookingTx(ctx context.Context, p CreateBookingParams) (models.Booking, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return models.Booking{}, err
	}
	defer tx.Rollback(ctx)

	// Serialize concurrent bookings for the same shop on the same window
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtext($1))`, p.ShopID); err != nil {
		return models.Booking{}, err
	}

	// Resolve branch_id if empty
	resolvedBranchID := p.BranchID
	if (resolvedBranchID == nil || *resolvedBranchID == "") && p.StaffID != nil && *p.StaffID != "" {
		var bID *string
		_ = tx.QueryRow(ctx, `SELECT branch_id::text FROM public.staff WHERE id = $1::uuid`, *p.StaffID).Scan(&bID)
		if bID != nil && *bID != "" {
			resolvedBranchID = bID
		}
	}
	if resolvedBranchID == nil || *resolvedBranchID == "" {
		var firstBranchID string
		err := tx.QueryRow(ctx, `
			SELECT id::text FROM public.branches WHERE shop_id = $1::uuid ORDER BY created_at ASC LIMIT 1
		`, p.ShopID).Scan(&firstBranchID)
		if err == nil && firstBranchID != "" {
			resolvedBranchID = &firstBranchID
		}
	}

	bookingType := p.BookingType
	if bookingType == "" {
		bookingType = "grooming"
	}
	nights := p.Nights
	if nights <= 0 {
		nights = 1
	}

	var assignedStaffID *string
	if bookingType == "boarding" {
		if p.CheckInDate == nil || p.CheckOutDate == nil || *p.CheckInDate == "" || *p.CheckOutDate == "" {
			return models.Booking{}, fmt.Errorf("%w: กรุณาเลือกวันเช็คอินและเช็คเอาท์", ErrSlotUnavailable)
		}
		var roomCount int
		if err := tx.QueryRow(ctx, `SELECT COALESCE(room_count, 1) FROM public.services WHERE id = $1::uuid AND shop_id = $2::uuid`, p.ServiceID, p.ShopID).Scan(&roomCount); err != nil {
			return models.Booking{}, err
		}
		if roomCount <= 0 {
			roomCount = 1
		}
		bRows, err := tx.Query(ctx, `
			SELECT check_in_date::text, check_out_date::text, status::text, created_at
			FROM public.bookings
			WHERE shop_id = $1::uuid AND service_id = $2::uuid
			  AND COALESCE(booking_type, 'grooming') = 'boarding'
			  AND status <> 'cancelled'
			  AND check_in_date IS NOT NULL AND check_out_date IS NOT NULL
		`, p.ShopID, p.ServiceID)
		if err != nil {
			return models.Booking{}, err
		}
		now := time.Now()
		booked := 0
		for bRows.Next() {
			var cIn, cOut, st string
			var createdAt time.Time
			if err := bRows.Scan(&cIn, &cOut, &st, &createdAt); err != nil {
				bRows.Close()
				return models.Booking{}, err
			}
			if st == "pending_payment" && now.Sub(createdAt) > 10*time.Minute {
				continue
			}
			if services.BoardingDateRangesOverlap(*p.CheckInDate, *p.CheckOutDate, cIn, cOut) {
				booked++
			}
		}
		bRows.Close()

		slRows, err := tx.Query(ctx, `
			SELECT start_time, end_time FROM public.slots
			WHERE shop_id = $1::uuid AND service_id = $2::uuid AND is_blocked = true
		`, p.ShopID, p.ServiceID)
		if err != nil {
			return models.Booking{}, err
		}
		bkk := time.FixedZone("Asia/Bangkok", 7*3600)
		blocked := 0
		for slRows.Next() {
			var st, en time.Time
			if err := slRows.Scan(&st, &en); err != nil {
				slRows.Close()
				return models.Booking{}, err
			}
			if services.BoardingDateRangesOverlap(*p.CheckInDate, *p.CheckOutDate, st.In(bkk).Format("2006-01-02"), en.In(bkk).Format("2006-01-02")) {
				blocked++
			}
		}
		slRows.Close()

		if booked+blocked >= roomCount {
			return models.Booking{}, fmt.Errorf("%w: ห้องพักประเภทนี้เต็มแล้วในช่วงวันที่เลือก กรุณาเลือกวันหรือประเภทห้องอื่น", ErrSlotUnavailable)
		}
	} else {
		// Fetch active staff pool
		staffQ := `SELECT id::text FROM public.staff WHERE shop_id = $1::uuid AND is_active = true`
		staffArgs := []any{p.ShopID}
		if resolvedBranchID != nil && *resolvedBranchID != "" {
			staffQ += ` AND (branch_id = $2::uuid OR branch_id IS NULL)`
			staffArgs = append(staffArgs, *resolvedBranchID)
		}
		staffQ += ` ORDER BY created_at ASC`

		sRows, err := tx.Query(ctx, staffQ, staffArgs...)
		if err != nil {
			return models.Booking{}, err
		}
		var activeStaffIDs []string
		for sRows.Next() {
			var id string
			if err := sRows.Scan(&id); err != nil {
				sRows.Close()
				return models.Booking{}, err
			}
			activeStaffIDs = append(activeStaffIDs, id)
		}
		sRows.Close()

		// Check overlapping bookings
		confQ := `
			SELECT staff_id::text, status::text, created_at
			FROM public.bookings
			WHERE shop_id = $1::uuid AND status <> 'cancelled' AND COALESCE(booking_type, 'grooming') = 'grooming' AND start_time < $2 AND end_time > $3
		`
		confArgs := []any{p.ShopID, p.EndTime, p.StartTime}
		if resolvedBranchID != nil && *resolvedBranchID != "" {
			confQ += ` AND branch_id = $4::uuid`
			confArgs = append(confArgs, *resolvedBranchID)
		}

		cRows, err := tx.Query(ctx, confQ, confArgs...)
		if err != nil {
			return models.Booking{}, err
		}
		now := time.Now()
		type overlap struct {
			staffID *string
		}
		var activeOverlaps []overlap
		for cRows.Next() {
			var stID *string
			var status string
			var createdAt time.Time
			if err := cRows.Scan(&stID, &status, &createdAt); err != nil {
				cRows.Close()
				return models.Booking{}, err
			}
			if status == "pending_payment" && now.Sub(createdAt) > 10*time.Minute {
				continue
			}
			activeOverlaps = append(activeOverlaps, overlap{staffID: stID})
		}
		cRows.Close()

		assignedStaffID = p.StaffID
		if assignedStaffID != nil && *assignedStaffID != "" {
			for _, ov := range activeOverlaps {
				if ov.staffID != nil && *ov.staffID == *assignedStaffID {
					return models.Booking{}, fmt.Errorf("%w: ช่างหรือผู้ให้บริการท่านนี้ติดคิวในช่วงเวลาดังกล่าวแล้ว กรุณาเลือกช่างท่านอื่นหรือเลือกรอบเวลาอื่น", ErrSlotUnavailable)
				}
			}
		} else {
			totalCap := 1
			if len(activeStaffIDs) > 1 {
				totalCap = len(activeStaffIDs)
			}
			if len(activeOverlaps) >= totalCap {
				return models.Booking{}, fmt.Errorf("%w: รอบเวลานี้มีผู้จองเต็มจำนวนแล้ว กรุณาเลือกรอบเวลาอื่น", ErrSlotUnavailable)
			}
			if len(activeStaffIDs) > 0 {
				busy := make(map[string]bool)
				for _, ov := range activeOverlaps {
					if ov.staffID != nil {
						busy[*ov.staffID] = true
					}
				}
				for _, id := range activeStaffIDs {
					if !busy[id] {
						chosen := id
						assignedStaffID = &chosen
						break
					}
				}
			}
		}
	}

	petsJSON := marshalPetsJSON(p.Pets)
	petCount := p.PetCount
	if petCount < 1 {
		petCount = 1
	}

	qIns := `
		INSERT INTO public.bookings (
			shop_id, service_id, branch_id, staff_id,
			customer_name, customer_phone, customer_line_id, customer_notes,
			booking_type, check_in_date, check_out_date, nights, pet_name, pet_type, pet_size, pet_count, pets,
			start_time, end_time, total_price, deposit_amount, status
		) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8, $9, $10::date, $11::date, $12, $13, $14, $15, $16, $17::jsonb, $18, $19, $20, $21, $22::public.booking_status)
		RETURNING ` + bookingSelectCols

	booking, err := scanBooking(tx.QueryRow(ctx, qIns,
		p.ShopID, p.ServiceID, resolvedBranchID, assignedStaffID,
		p.CustomerName, p.CustomerPhone, p.CustomerLineID, p.CustomerNotes,
		bookingType, p.CheckInDate, p.CheckOutDate, nights, p.PetName, p.PetType, p.PetSize, petCount, petsJSON,
		p.StartTime, p.EndTime, p.TotalPrice, p.DepositAmount, p.Status,
	))
	if err != nil {
		return models.Booking{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return models.Booking{}, err
	}
	return booking, nil
}

func (r *Repository) GetBookingWithRelations(ctx context.Context, bookingID string) (models.Booking, error) {
	b, err := scanBooking(r.pool.QueryRow(ctx, `SELECT `+bookingSelectCols+` FROM public.bookings WHERE id = $1::uuid LIMIT 1`, bookingID))
	if err != nil {
		return b, err
	}
	return r.hydrateBookingRelations(ctx, b)
}

func (r *Repository) GetLatestBookingByCustomerLineID(ctx context.Context, lineUserID string) (models.Booking, error) {
	b, err := scanBooking(r.pool.QueryRow(ctx, `
		SELECT `+bookingSelectCols+`
		FROM public.bookings
		WHERE customer_line_id = $1
		ORDER BY start_time DESC
		LIMIT 1
	`, lineUserID))
	if err != nil {
		return b, err
	}
	return r.hydrateBookingRelations(ctx, b)
}

func (r *Repository) hydrateBookingRelations(ctx context.Context, b models.Booking) (models.Booking, error) {
	if shop, err := r.GetShopByID(ctx, b.ShopID); err == nil {
		b.Shop = &shop
		b.Shops = &shop
	}
	if svc, err := r.GetServiceByID(ctx, b.ServiceID, b.ShopID); err == nil {
		b.Service = &svc
		b.Services = &svc
	}
	if b.BranchID != nil && *b.BranchID != "" {
		if br, err := r.GetBranchByID(ctx, *b.BranchID); err == nil {
			b.Branch = &br
		}
	}
	if b.StaffID != nil && *b.StaffID != "" {
		var st models.Staff
		err := r.pool.QueryRow(ctx, `
			SELECT id::text, shop_id::text, branch_id::text, name, nickname, role_title, avatar_url, is_active, created_at, updated_at
			FROM public.staff WHERE id = $1::uuid LIMIT 1
		`, *b.StaffID).Scan(
			&st.ID, &st.ShopID, &st.BranchID, &st.Name, &st.Nickname,
			&st.RoleTitle, &st.AvatarURL, &st.IsActive, &st.CreatedAt, &st.UpdatedAt,
		)
		if err == nil {
			b.Staff = &st
		}
	}
	return b, nil
}

func (r *Repository) UpdateBookingStatus(ctx context.Context, bookingID, status string) error {
	tag, err := r.pool.Exec(ctx, `
		UPDATE public.bookings SET status = $1::public.booking_status, updated_at = now() WHERE id = $2::uuid
	`, status, bookingID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *Repository) ExpireBookingIfPending(ctx context.Context, bookingID string) error {
	_, err := r.pool.Exec(ctx, `
		UPDATE public.bookings
		SET status = 'cancelled', updated_at = now()
		WHERE id = $1::uuid AND status = 'pending_payment'
	`, bookingID)
	return err
}

func (r *Repository) RecordSlipAttempt(ctx context.Context, bookingID string, raw json.RawMessage) error {
	_, err := r.pool.Exec(ctx, `
		UPDATE public.bookings SET slip_raw_data = $1::jsonb, updated_at = now() WHERE id = $2::uuid
	`, raw, bookingID)
	return err
}

func (r *Repository) SaveManualSlipPending(ctx context.Context, bookingID string, slipURL *string) error {
	_, err := r.pool.Exec(ctx, `
		UPDATE public.bookings
		SET slip_url = COALESCE($1, slip_url), updated_at = now()
		WHERE id = $2::uuid
	`, slipURL, bookingID)
	return err
}

func (r *Repository) MarkLowBalanceAlertSent(ctx context.Context, shopID, month string) error {
	_, err := r.pool.Exec(ctx, `
		UPDATE public.shops SET low_balance_alert_month = $1, updated_at = now() WHERE id = $2::uuid
	`, month, shopID)
	return err
}

func (r *Repository) ConfirmBookingWithSlipTx(ctx context.Context, bookingID, shopID string, slipURL *string, transRef string, raw json.RawMessage, mode, currentMonth string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if transRef != "" {
		var existingID string
		err := tx.QueryRow(ctx, `
			SELECT id::text FROM public.bookings WHERE slip_trans_ref = $1 AND id <> $2::uuid LIMIT 1
		`, transRef, bookingID).Scan(&existingID)
		if err == nil && existingID != "" {
			return ErrDuplicateSlipRef
		}
	}

	var refPtr *string
	if transRef != "" {
		refPtr = &transRef
	}

	_, err = tx.Exec(ctx, `
		UPDATE public.bookings
		SET status = 'confirmed',
		    slip_url = $1,
		    slip_trans_ref = $2,
		    slip_verified_at = now(),
		    slip_raw_data = $3::jsonb,
		    updated_at = now()
		WHERE id = $4::uuid
	`, slipURL, refPtr, raw, bookingID)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return ErrDuplicateSlipRef
		}
		return err
	}

	switch mode {
	case services.ModeAutoCredit:
		_, err = tx.Exec(ctx, `
			UPDATE public.shops
			SET used_slips_this_month = CASE WHEN quota_month = $2 THEN COALESCE(used_slips_this_month, 0) ELSE 0 END,
			    grace_used_this_month = CASE WHEN quota_month = $2 THEN COALESCE(grace_used_this_month, 0) ELSE 0 END,
			    quota_month = $2,
			    credit_balance = GREATEST(0, COALESCE(credit_balance, 0) - 1),
			    updated_at = now()
			WHERE id = $1::uuid
		`, shopID, currentMonth)
	case services.ModeAutoGrace:
		_, err = tx.Exec(ctx, `
			UPDATE public.shops
			SET used_slips_this_month = CASE WHEN quota_month = $2 THEN COALESCE(used_slips_this_month, 0) ELSE 0 END,
			    grace_used_this_month = CASE WHEN quota_month = $2 THEN COALESCE(grace_used_this_month, 0) + 1 ELSE 1 END,
			    quota_month = $2,
			    updated_at = now()
			WHERE id = $1::uuid
		`, shopID, currentMonth)
	default:
		_, err = tx.Exec(ctx, `
			UPDATE public.shops
			SET used_slips_this_month = CASE WHEN quota_month = $2 THEN COALESCE(used_slips_this_month, 0) + 1 ELSE 1 END,
			    grace_used_this_month = CASE WHEN quota_month = $2 THEN COALESCE(grace_used_this_month, 0) ELSE 0 END,
			    quota_month = $2,
			    updated_at = now()
			WHERE id = $1::uuid
		`, shopID, currentMonth)
	}
	if err != nil {
		return err
	}

	return tx.Commit(ctx)
}

func (r *Repository) RecordCreditTopupTx(ctx context.Context, shopID, packID string, credits int, amountTHB float64, slipURL *string, transRef string) (models.CreditTopup, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return models.CreditTopup{}, err
	}
	defer tx.Rollback(ctx)

	var refPtr *string
	if transRef != "" {
		var existing string
		if err := tx.QueryRow(ctx, `SELECT id::text FROM public.credit_topups WHERE slip_trans_ref = $1 LIMIT 1`, transRef).Scan(&existing); err == nil && existing != "" {
			return models.CreditTopup{}, ErrDuplicateSlipRef
		}
		refPtr = &transRef
	}

	var topup models.CreditTopup
	err = tx.QueryRow(ctx, `
		INSERT INTO public.credit_topups (shop_id, pack_id, credits, amount_thb, slip_url, slip_trans_ref, status)
		VALUES ($1::uuid, $2, $3, $4, $5, $6, 'completed')
		RETURNING id::text, shop_id::text, pack_id, credits, amount_thb::float8, slip_url, slip_trans_ref, status, created_at
	`, shopID, packID, credits, amountTHB, slipURL, refPtr).Scan(
		&topup.ID, &topup.ShopID, &topup.PackID, &topup.Credits, &topup.AmountTHB,
		&topup.SlipURL, &topup.SlipTransRef, &topup.Status, &topup.CreatedAt,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return models.CreditTopup{}, ErrDuplicateSlipRef
		}
		return models.CreditTopup{}, err
	}

	if _, err := tx.Exec(ctx, `
		UPDATE public.shops SET credit_balance = COALESCE(credit_balance, 0) + $1, updated_at = now() WHERE id = $2::uuid
	`, credits, shopID); err != nil {
		return models.CreditTopup{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return models.CreditTopup{}, err
	}
	return topup, nil
}

func (r *Repository) GetBillingSummary(ctx context.Context, shop models.Shop, currentMonth, platformPromptPayID, platformPromptPayName string) (models.BillingSummary, error) {
	used := shop.UsedSlipsThisMonth
	graceUsed := shop.GraceUsedThisMonth
	if shop.QuotaMonth != currentMonth {
		used = 0
		graceUsed = 0
	}
	monthlyQuota := services.EffectiveMonthlyQuota(shop.Plan)
	monthlyRem := monthlyQuota - used
	if monthlyRem < 0 {
		monthlyRem = 0
	}
	graceRem := services.GraceBufferLimit - graceUsed
	if graceRem < 0 {
		graceRem = 0
	}

	var roiTotal float64
	var roiCount int
	_ = r.pool.QueryRow(ctx, `
		SELECT COALESCE(SUM(deposit_amount), 0)::float8, COUNT(*)::int
		FROM public.bookings
		WHERE shop_id = $1::uuid
		  AND status IN ('confirmed', 'completed')
		  AND to_char(created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM') = $2
	`, shop.ID, currentMonth).Scan(&roiTotal, &roiCount)

	rows, err := r.pool.Query(ctx, `
		SELECT id::text, shop_id::text, pack_id, credits, amount_thb::float8, slip_url, slip_trans_ref, status, created_at
		FROM public.credit_topups
		WHERE shop_id = $1::uuid
		ORDER BY created_at DESC
		LIMIT 20
	`, shop.ID)
	topups := make([]models.CreditTopup, 0)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var tp models.CreditTopup
			if err := rows.Scan(&tp.ID, &tp.ShopID, &tp.PackID, &tp.Credits, &tp.AmountTHB, &tp.SlipURL, &tp.SlipTransRef, &tp.Status, &tp.CreatedAt); err == nil {
				topups = append(topups, tp)
			}
		}
	}

	return models.BillingSummary{
		Plan:                  shop.Plan,
		SubscriptionStatus:    shop.SubscriptionStatus,
		QuotaMonth:            currentMonth,
		MonthlyQuota:          monthlyQuota,
		UsedThisMonth:         used,
		MonthlyRemaining:      monthlyRem,
		CreditBalance:         shop.CreditBalance,
		GraceLimit:            services.GraceBufferLimit,
		GraceUsed:             graceUsed,
		GraceRemaining:        graceRem,
		TotalAutoRemaining:    monthlyRem + shop.CreditBalance,
		ROIDepositTotal:       roiTotal,
		ROIVerifiedCount:      roiCount,
		SuggestPro:            services.ShouldSuggestProUpgrade(shop.Plan, used),
		PlatformPromptPayID:   platformPromptPayID,
		PlatformPromptPayName: platformPromptPayName,
		Topups:                topups,
	}, nil
}

func (r *Repository) SearchBookings(ctx context.Context, shopID, query string) ([]models.Booking, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT `+bookingSelectCols+`
		FROM public.bookings
		WHERE shop_id = $1::uuid
		  AND (
		    COALESCE(customer_phone, '') ILIKE '%' || $2 || '%'
		    OR id::text ILIKE $2 || '%'
		    OR id::text ILIKE '%' || $2 || '%'
		  )
		ORDER BY start_time DESC
		LIMIT 10
	`, shopID, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	services, _ := r.ListServicesByShop(ctx, shopID, false)
	branches, _ := r.ListBranchesByShop(ctx, shopID, false)
	staff, _ := r.ListStaffByShop(ctx, shopID, false)
	svcMap := mapServices(services)
	brMap := mapBranches(branches)
	stMap := mapStaff(staff)

	out := make([]models.Booking, 0)
	for rows.Next() {
		b, err := scanBooking(rows)
		if err != nil {
			return nil, err
		}
		attachMaps(&b, svcMap, brMap, stMap)
		out = append(out, b)
	}
	return out, rows.Err()
}

func (r *Repository) ListDashboardBookings(ctx context.Context, shopID string) ([]models.Booking, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT `+bookingSelectCols+`
		FROM public.bookings
		WHERE shop_id = $1::uuid
		ORDER BY start_time DESC
		LIMIT 500
	`, shopID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	services, _ := r.ListServicesByShop(ctx, shopID, false)
	branches, _ := r.ListBranchesByShop(ctx, shopID, false)
	staff, _ := r.ListStaffByShop(ctx, shopID, false)
	svcMap := mapServices(services)
	brMap := mapBranches(branches)
	stMap := mapStaff(staff)

	out := make([]models.Booking, 0)
	for rows.Next() {
		b, err := scanBooking(rows)
		if err != nil {
			return nil, err
		}
		attachMaps(&b, svcMap, brMap, stMap)
		out = append(out, b)
	}
	return out, rows.Err()
}

func (r *Repository) CreateManualBooking(ctx context.Context, p CreateBookingParams) (models.Booking, error) {
	resolvedBranchID := p.BranchID
	if (resolvedBranchID == nil || *resolvedBranchID == "") && p.StaffID != nil && *p.StaffID != "" {
		var bID *string
		_ = r.pool.QueryRow(ctx, `SELECT branch_id::text FROM public.staff WHERE id = $1::uuid`, *p.StaffID).Scan(&bID)
		if bID != nil && *bID != "" {
			resolvedBranchID = bID
		}
	}
	if resolvedBranchID == nil || *resolvedBranchID == "" {
		var firstBranchID string
		err := r.pool.QueryRow(ctx, `SELECT id::text FROM public.branches WHERE shop_id = $1::uuid ORDER BY created_at ASC LIMIT 1`, p.ShopID).Scan(&firstBranchID)
		if err == nil && firstBranchID != "" {
			resolvedBranchID = &firstBranchID
		}
	}

	bookingType := p.BookingType
	if bookingType == "" {
		bookingType = "grooming"
	}
	nights := p.Nights
	if nights <= 0 {
		nights = 1
	}

	petsJSON := marshalPetsJSON(p.Pets)
	petCount := p.PetCount
	if petCount < 1 {
		petCount = 1
	}

	b, err := scanBooking(r.pool.QueryRow(ctx, `
		INSERT INTO public.bookings (
			shop_id, service_id, branch_id, staff_id,
			customer_name, customer_phone, customer_line_id, customer_notes,
			booking_type, check_in_date, check_out_date, nights, pet_name, pet_type, pet_size, pet_count, pets,
			start_time, end_time, total_price, deposit_amount, status
		) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8, $9, $10::date, $11::date, $12, $13, $14, $15, $16, $17::jsonb, $18, $19, $20, $21, $22::public.booking_status)
		RETURNING `+bookingSelectCols,
		p.ShopID, p.ServiceID, resolvedBranchID, p.StaffID,
		p.CustomerName, p.CustomerPhone, p.CustomerLineID, p.CustomerNotes,
		bookingType, p.CheckInDate, p.CheckOutDate, nights, p.PetName, p.PetType, p.PetSize, petCount, petsJSON,
		p.StartTime, p.EndTime, p.TotalPrice, p.DepositAmount, p.Status,
	))
	if err != nil {
		return b, err
	}
	if svc, err := r.GetServiceByID(ctx, b.ServiceID, b.ShopID); err == nil {
		b.Service = &svc
		b.Services = &svc
	}
	return b, nil
}

func (r *Repository) GetBoardingAvailability(ctx context.Context, shopID, checkIn, checkOut string) ([]models.BoardingRoomAvailability, error) {
	nights, err := services.ComputeBoardingNights(checkIn, checkOut)
	if err != nil {
		return nil, err
	}

	svcs, err := r.ListServicesByShop(ctx, shopID, true)
	if err != nil {
		return nil, err
	}

	bRows, err := r.pool.Query(ctx, `
		SELECT service_id::text, check_in_date::text, check_out_date::text, status::text, created_at
		FROM public.bookings
		WHERE shop_id = $1::uuid
		  AND COALESCE(booking_type, 'grooming') = 'boarding'
		  AND status <> 'cancelled'
		  AND check_in_date IS NOT NULL AND check_out_date IS NOT NULL
	`, shopID)
	if err != nil {
		return nil, err
	}
	defer bRows.Close()

	now := time.Now()
	bookedBySvc := make(map[string]int)
	for bRows.Next() {
		var svcID, cIn, cOut, st string
		var createdAt time.Time
		if err := bRows.Scan(&svcID, &cIn, &cOut, &st, &createdAt); err != nil {
			return nil, err
		}
		if st == "pending_payment" && now.Sub(createdAt) > 10*time.Minute {
			continue
		}
		if services.BoardingDateRangesOverlap(checkIn, checkOut, cIn, cOut) {
			bookedBySvc[svcID]++
		}
	}
	if err := bRows.Err(); err != nil {
		return nil, err
	}

	slRows, err := r.pool.Query(ctx, `
		SELECT service_id::text, start_time, end_time
		FROM public.slots
		WHERE shop_id = $1::uuid AND service_id IS NOT NULL AND is_blocked = true
	`, shopID)
	if err != nil {
		return nil, err
	}
	defer slRows.Close()

	bkk := time.FixedZone("Asia/Bangkok", 7*3600)
	blockedBySvc := make(map[string]int)
	for slRows.Next() {
		var svcID string
		var st, en time.Time
		if err := slRows.Scan(&svcID, &st, &en); err != nil {
			return nil, err
		}
		if services.BoardingDateRangesOverlap(checkIn, checkOut, st.In(bkk).Format("2006-01-02"), en.In(bkk).Format("2006-01-02")) {
			blockedBySvc[svcID]++
		}
	}
	if err := slRows.Err(); err != nil {
		return nil, err
	}

	rooms := make([]models.BoardingRoomAvailability, 0)
	for _, svc := range svcs {
		if svc.ServiceType != "boarding" {
			continue
		}
		total := svc.RoomCount
		if total <= 0 {
			total = 1
		}
		booked := bookedBySvc[svc.ID]
		blocked := blockedBySvc[svc.ID]
		avail := total - booked - blocked
		if avail < 0 {
			avail = 0
		}
		maxPets := svc.MaxPets
		if maxPets < 1 {
			maxPets = 1
		}
		rooms = append(rooms, models.BoardingRoomAvailability{
			ServiceID:      svc.ID,
			Title:          svc.Title,
			Description:    svc.Description,
			Price:          svc.Price,
			MaxPets:        maxPets,
			PetCountPrices: svc.PetCountPrices,
			DepositAmount:  svc.DepositAmount,
			TotalRooms:     total,
			BookedRooms:    booked,
			BlockedRooms:   blocked,
			AvailableRooms: avail,
			Nights:         nights,
			TotalPrice:     svc.Price * float64(nights),
		})
	}
	return rooms, nil
}

func (r *Repository) CreateBlockedSlot(ctx context.Context, shopID string, serviceID *string, start, end time.Time, reason string) (models.Slot, error) {
	var sl models.Slot
	err := r.pool.QueryRow(ctx, `
		INSERT INTO public.slots (shop_id, service_id, start_time, end_time, reason, is_blocked)
		VALUES ($1::uuid, $2::uuid, $3, $4, $5, true)
		RETURNING id::text, shop_id::text, service_id::text, start_time, end_time, reason, is_blocked, created_at
	`, shopID, serviceID, start, end, reason).Scan(
		&sl.ID, &sl.ShopID, &sl.ServiceID, &sl.StartTime, &sl.EndTime, &sl.Reason, &sl.IsBlocked, &sl.CreatedAt,
	)
	return sl, err
}

func (r *Repository) DeleteBlockedSlot(ctx context.Context, slotID, shopID string) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM public.slots WHERE id = $1::uuid AND shop_id = $2::uuid`, slotID, shopID)
	return err
}

func marshalPetsJSON(pets []models.BookingPet) []byte {
	if len(pets) == 0 {
		return []byte("[]")
	}
	b, err := json.Marshal(pets)
	if err != nil {
		return []byte("[]")
	}
	return b
}

func (r *Repository) SaveService(ctx context.Context, id *string, shopID, title string, desc *string, serviceType string, roomCount, maxPets int, petCountPrices map[string]float64, durationMin int, price float64, deposit *float64, isActive bool) error {
	if serviceType == "" {
		serviceType = "grooming"
	}
	if roomCount <= 0 {
		roomCount = 1
	}
	if maxPets <= 0 {
		maxPets = 1
	}
	if petCountPrices == nil {
		petCountPrices = map[string]float64{}
	}
	tierJSON, err := json.Marshal(petCountPrices)
	if err != nil {
		tierJSON = []byte("{}")
	}
	if id != nil && *id != "" {
		_, err := r.pool.Exec(ctx, `
			UPDATE public.services
			SET title = $1, description = $2, service_type = $3, room_count = $4, max_pets = $5, pet_count_prices = $6::jsonb, duration_min = $7, price = $8, deposit_amount = $9, is_active = $10, updated_at = now()
			WHERE id = $11::uuid AND shop_id = $12::uuid
		`, title, desc, serviceType, roomCount, maxPets, tierJSON, durationMin, price, deposit, isActive, *id, shopID)
		return err
	}
	_, err = r.pool.Exec(ctx, `
		INSERT INTO public.services (shop_id, title, description, service_type, room_count, max_pets, pet_count_prices, duration_min, price, deposit_amount, is_active, sort_order)
		VALUES ($1::uuid, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, true, 99)
	`, shopID, title, desc, serviceType, roomCount, maxPets, tierJSON, durationMin, price, deposit)
	return err
}

func (r *Repository) DeleteService(ctx context.Context, serviceID, shopID string) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM public.services WHERE id = $1::uuid AND shop_id = $2::uuid`, serviceID, shopID)
	return err
}

func (r *Repository) UpdateShopLegacyBranch(ctx context.Context, shopID, branchName string, addr, phone *string) error {
	_, err := r.pool.Exec(ctx, `
		UPDATE public.shops
		SET branch_name = $1, branch_address = $2, branch_phone = $3, updated_at = now()
		WHERE id = $4::uuid
	`, branchName, addr, phone, shopID)
	return err
}

type UpdateShopSettingsParams struct {
	ShopID          string
	Name            string
	LogoURL         *string
	HasLogoURL      bool
	Phone           *string
	PromptPayID     string
	PromptPayName   *string
	DefaultDeposit  float64
	OpenTime        string
	CloseTime       string
	HasBreak        bool
	BreakStartTime  *string
	BreakEndTime    *string
	ClosedDays      []int
	SlotIntervalMin int
	EnabledServices []string
	LineNotifyToken *string
}

func (r *Repository) UpdateShopSettings(ctx context.Context, p UpdateShopSettingsParams) error {
	if p.ClosedDays == nil {
		p.ClosedDays = []int{}
	}
	if p.HasLogoURL {
		_, err := r.pool.Exec(ctx, `
			UPDATE public.shops
			SET name = $1, logo_url = $2, phone = $3, promptpay_id = $4, promptpay_name = $5,
			    default_deposit = $6, open_time = $7::time, close_time = $8::time,
			    has_break = $9, break_start_time = $10::time, break_end_time = $11::time,
			    closed_days = $12, slot_interval_min = $13, line_notify_token = $14,
			    enabled_services = COALESCE($15, enabled_services), updated_at = now()
			WHERE id = $16::uuid
		`, p.Name, p.LogoURL, p.Phone, p.PromptPayID, p.PromptPayName,
			p.DefaultDeposit, p.OpenTime, p.CloseTime,
			p.HasBreak, p.BreakStartTime, p.BreakEndTime,
			p.ClosedDays, p.SlotIntervalMin, p.LineNotifyToken, nilIfEmptySlice(p.EnabledServices), p.ShopID)
		return err
	}
	_, err := r.pool.Exec(ctx, `
		UPDATE public.shops
		SET name = $1, phone = $2, promptpay_id = $3, promptpay_name = $4,
		    default_deposit = $5, open_time = $6::time, close_time = $7::time,
		    has_break = $8, break_start_time = $9::time, break_end_time = $10::time,
		    closed_days = $11, slot_interval_min = $12, line_notify_token = $13,
		    enabled_services = COALESCE($14, enabled_services), updated_at = now()
		WHERE id = $15::uuid
	`, p.Name, p.Phone, p.PromptPayID, p.PromptPayName,
		p.DefaultDeposit, p.OpenTime, p.CloseTime,
		p.HasBreak, p.BreakStartTime, p.BreakEndTime,
		p.ClosedDays, p.SlotIntervalMin, p.LineNotifyToken, nilIfEmptySlice(p.EnabledServices), p.ShopID)
	return err
}

func nilIfEmptySlice(s []string) []string {
	if len(s) == 0 {
		return nil
	}
	return s
}

func (r *Repository) UpdateShopLogoURL(ctx context.Context, shopID, logoURL string) error {
	_, err := r.pool.Exec(ctx, `UPDATE public.shops SET logo_url = $1, updated_at = now() WHERE id = $2::uuid`, logoURL, shopID)
	return err
}

type SaveBranchParams struct {
	ID             *string
	ShopID         string
	Plan           string
	Name           string
	Address        *string
	Phone          *string
	PromptPayID    *string
	PromptPayName  *string
	OpenTime       string
	CloseTime      string
	HasBreak       bool
	BreakStartTime *string
	BreakEndTime   *string
	ClosedDays     []int
	IsActive       bool
}

func (r *Repository) SaveBranch(ctx context.Context, p SaveBranchParams) error {
	if p.ClosedDays == nil {
		p.ClosedDays = []int{}
	}
	if p.ID != nil && *p.ID != "" {
		_, err := r.pool.Exec(ctx, `
			UPDATE public.branches
			SET name = $1, address = $2, phone = $3, promptpay_id = $4, promptpay_name = $5,
			    open_time = $6::time, close_time = $7::time, has_break = $8,
			    break_start_time = $9::time, break_end_time = $10::time,
			    closed_days = $11, is_active = $12, updated_at = now()
			WHERE id = $13::uuid AND shop_id = $14::uuid
		`, p.Name, p.Address, p.Phone, p.PromptPayID, p.PromptPayName,
			p.OpenTime, p.CloseTime, p.HasBreak, p.BreakStartTime, p.BreakEndTime,
			p.ClosedDays, p.IsActive, *p.ID, p.ShopID)
		return err
	}

	plan := strings.ToLower(p.Plan)
	maxBranches := 1
	if plan == "pro" {
		maxBranches = -1
	}

	if maxBranches > 0 {
		var count int
		if err := r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM public.branches WHERE shop_id = $1::uuid`, p.ShopID).Scan(&count); err != nil {
			return err
		}
		if count >= maxBranches {
			return fmt.Errorf("%w: แพ็กเกจฟรีรองรับ %d สาขา อัปเกรดเป็น PawSoon Pro เพื่อเพิ่มสาขาไม่จำกัด", ErrPlanLimitReached, maxBranches)
		}
	}

	_, err := r.pool.Exec(ctx, `
		INSERT INTO public.branches (
			shop_id, name, address, phone, promptpay_id, promptpay_name,
			open_time, close_time, has_break, break_start_time, break_end_time, closed_days, is_active
		) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7::time, $8::time, $9, $10::time, $11::time, $12, $13)
	`, p.ShopID, p.Name, p.Address, p.Phone, p.PromptPayID, p.PromptPayName,
		p.OpenTime, p.CloseTime, p.HasBreak, p.BreakStartTime, p.BreakEndTime, p.ClosedDays, p.IsActive)
	return err
}

func (r *Repository) DeleteBranch(ctx context.Context, branchID, shopID string) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM public.branches WHERE id = $1::uuid AND shop_id = $2::uuid`, branchID, shopID)
	return err
}

type SaveStaffParams struct {
	ID         *string
	ShopID     string
	Plan       string
	BranchID   *string
	Name       string
	Nickname   *string
	RoleTitle  string
	AvatarURL  *string
	IsActive   bool
	ServiceIDs *[]string
}

func (r *Repository) SaveStaffTx(ctx context.Context, p SaveStaffParams) (string, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx)

	var staffID string
	if p.ID != nil && *p.ID != "" {
		staffID = *p.ID
		_, err := tx.Exec(ctx, `
			UPDATE public.staff
			SET branch_id = $1::uuid, name = $2, nickname = $3, role_title = $4, avatar_url = $5, is_active = $6, updated_at = now()
			WHERE id = $7::uuid AND shop_id = $8::uuid
		`, p.BranchID, p.Name, p.Nickname, p.RoleTitle, p.AvatarURL, p.IsActive, staffID, p.ShopID)
		if err != nil {
			return "", err
		}
	} else {
		plan := strings.ToLower(p.Plan)
		maxStaff := 2
		if plan == "pro" {
			maxStaff = -1
		}
		if maxStaff > 0 {
			var count int
			if err := tx.QueryRow(ctx, `SELECT COUNT(*) FROM public.staff WHERE shop_id = $1::uuid`, p.ShopID).Scan(&count); err != nil {
				return "", err
			}
			if count >= maxStaff {
				return "", fmt.Errorf("%w: แพ็กเกจฟรีรองรับช่างสูงสุด %d ท่าน อัปเกรดเป็น PawSoon Pro เพื่อเพิ่มไม่จำกัด", ErrPlanLimitReached, maxStaff)
			}
		}

		err := tx.QueryRow(ctx, `
			INSERT INTO public.staff (shop_id, branch_id, name, nickname, role_title, avatar_url, is_active)
			VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7)
			RETURNING id::text
		`, p.ShopID, p.BranchID, p.Name, p.Nickname, p.RoleTitle, p.AvatarURL, p.IsActive).Scan(&staffID)
		if err != nil {
			return "", err
		}
	}

	if p.ServiceIDs != nil && staffID != "" {
		if _, err := tx.Exec(ctx, `DELETE FROM public.staff_services WHERE staff_id = $1::uuid`, staffID); err != nil {
			return "", err
		}
		for _, svcID := range *p.ServiceIDs {
			if _, err := tx.Exec(ctx, `
				INSERT INTO public.staff_services (staff_id, service_id) VALUES ($1::uuid, $2::uuid) ON CONFLICT DO NOTHING
			`, staffID, svcID); err != nil {
				return "", err
			}
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return "", err
	}
	return staffID, nil
}

func (r *Repository) DeleteStaff(ctx context.Context, staffID, shopID string) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM public.staff WHERE id = $1::uuid AND shop_id = $2::uuid`, staffID, shopID)
	return err
}

func (r *Repository) UpdateShopStripeCustomerID(ctx context.Context, shopID, customerID string) error {
	_, err := r.pool.Exec(ctx, `UPDATE public.shops SET stripe_customer_id = $1, updated_at = now() WHERE id = $2::uuid`, customerID, shopID)
	return err
}

func (r *Repository) UpdateShopSubscription(ctx context.Context, shopID, planID, status string, quota int, customerID, subID *string) error {
	_, err := r.pool.Exec(ctx, `
		UPDATE public.shops
		SET plan = $1,
		    subscription_status = $2,
		    monthly_slip_quota = $3,
		    stripe_customer_id = COALESCE($4, stripe_customer_id),
		    stripe_subscription_id = COALESCE($5, stripe_subscription_id),
		    updated_at = now()
		WHERE id = $6::uuid
	`, planID, status, quota, customerID, subID, shopID)
	return err
}

func (r *Repository) UpdateSubscriptionByStripeCustomer(ctx context.Context, customerID, status string, periodEnd *time.Time) error {
	_, err := r.pool.Exec(ctx, `
		UPDATE public.shops
		SET subscription_status = $1,
		    current_period_end = COALESCE($2, current_period_end),
		    updated_at = now()
		WHERE stripe_customer_id = $3
	`, status, periodEnd, customerID)
	return err
}

func mapServices(list []models.Service) map[string]models.Service {
	m := make(map[string]models.Service, len(list))
	for _, s := range list {
		m[s.ID] = s
	}
	return m
}

func mapBranches(list []models.Branch) map[string]models.Branch {
	m := make(map[string]models.Branch, len(list))
	for _, b := range list {
		m[b.ID] = b
	}
	return m
}

func mapStaff(list []models.Staff) map[string]models.Staff {
	m := make(map[string]models.Staff, len(list))
	for _, st := range list {
		m[st.ID] = st
	}
	return m
}

func attachMaps(b *models.Booking, svcMap map[string]models.Service, brMap map[string]models.Branch, stMap map[string]models.Staff) {
	if svc, ok := svcMap[b.ServiceID]; ok {
		s := svc
		b.Service = &s
		b.Services = &s
	}
	if b.BranchID != nil {
		if br, ok := brMap[*b.BranchID]; ok {
			brCopy := br
			b.Branch = &brCopy
		}
	}
	if b.StaffID != nil {
		if st, ok := stMap[*b.StaffID]; ok {
			stCopy := st
			b.Staff = &stCopy
		}
	}
}
