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
	"qflow/backend/internal/models"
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
	slot_interval_min, line_user_id, line_notify_token, COALESCE(admin_pin, '1234'),
	COALESCE(plan, 'basic'), COALESCE(subscription_status, 'active'),
	stripe_customer_id, stripe_subscription_id,
	COALESCE(monthly_slip_quota, 30), COALESCE(used_slips_this_month, 0),
	current_period_end, is_active, created_at, updated_at
`

func scanShop(row pgx.Row) (models.Shop, error) {
	var s models.Shop
	err := row.Scan(
		&s.ID, &s.Slug, &s.Name, &s.LogoURL, &s.Phone, &s.PromptPayID, &s.PromptPayName,
		&s.DefaultDeposit, &s.OpenTime, &s.CloseTime,
		&s.HasBreak, &s.BreakStartTime, &s.BreakEndTime,
		&s.ClosedDays, &s.BranchName, &s.BranchAddress, &s.BranchPhone,
		&s.SlotIntervalMin, &s.LineUserID, &s.LineNotifyToken, &s.AdminPIN,
		&s.Plan, &s.SubscriptionStatus,
		&s.StripeCustomerID, &s.StripeSubID,
		&s.MonthlySlipQuota, &s.UsedSlipsThisMonth,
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
}

func (r *Repository) CreateShopTx(ctx context.Context, p CreateShopParams) (models.Shop, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return models.Shop{}, err
	}
	defer tx.Rollback(ctx)

	plan := p.Plan
	if plan == "" {
		plan = "basic"
	}
	quota := p.MonthlySlipQuota
	if quota <= 0 {
		quota = 30
	}

	qShop := `
		INSERT INTO public.shops (
			name, slug, logo_url, promptpay_id, promptpay_name, default_deposit,
			line_user_id, phone, open_time, close_time, slot_interval_min,
			is_active, plan, subscription_status, monthly_slip_quota
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::time, $10::time, 30, true, $11, 'active', $12)
		RETURNING ` + shopSelectCols

	shop, err := scanShop(tx.QueryRow(ctx, qShop,
		p.Name, p.Slug, p.LogoURL, p.PromptPayID, p.PromptPayName, p.DefaultDeposit,
		p.LineUserID, p.Phone, p.OpenTime, p.CloseTime, plan, quota,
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
			shop_id, title, duration_min, price, deposit_amount, is_active, sort_order
		) VALUES ($1::uuid, $2, $3, $4, $5, true, 1)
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
	id::text, shop_id::text, title, description, duration_min,
	price::float8, deposit_amount::float8, is_active, sort_order, created_at, updated_at
`

func scanService(row pgx.Row) (models.Service, error) {
	var s models.Service
	err := row.Scan(
		&s.ID, &s.ShopID, &s.Title, &s.Description, &s.DurationMin,
		&s.Price, &s.DepositAmount, &s.IsActive, &s.SortOrder, &s.CreatedAt, &s.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return s, ErrNotFound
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
		SELECT id::text, shop_id::text, start_time, end_time, reason, is_blocked, created_at
		FROM public.slots
		WHERE shop_id = $1::uuid AND start_time >= $2 AND start_time <= $3
		ORDER BY start_time ASC
	`, shopID, start, end)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]models.Slot, 0)
	for rows.Next() {
		var sl models.Slot
		if err := rows.Scan(&sl.ID, &sl.ShopID, &sl.StartTime, &sl.EndTime, &sl.Reason, &sl.IsBlocked, &sl.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, sl)
	}
	return out, rows.Err()
}

func (r *Repository) ListAllSlotsByShop(ctx context.Context, shopID string) ([]models.Slot, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id::text, shop_id::text, start_time, end_time, reason, is_blocked, created_at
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
		if err := rows.Scan(&sl.ID, &sl.ShopID, &sl.StartTime, &sl.EndTime, &sl.Reason, &sl.IsBlocked, &sl.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, sl)
	}
	return out, rows.Err()
}

const bookingSelectCols = `
	id::text, shop_id::text, service_id::text, branch_id::text, staff_id::text,
	customer_name, COALESCE(customer_phone, ''), customer_line_id, customer_notes,
	start_time, end_time, total_price::float8, deposit_amount::float8, status::text,
	slip_url, slip_trans_ref, slip_verified_at, slip_raw_data, created_at, updated_at
`

func scanBooking(row pgx.Row) (models.Booking, error) {
	var b models.Booking
	err := row.Scan(
		&b.ID, &b.ShopID, &b.ServiceID, &b.BranchID, &b.StaffID,
		&b.CustomerName, &b.CustomerPhone, &b.CustomerLineID, &b.CustomerNotes,
		&b.StartTime, &b.EndTime, &b.TotalPrice, &b.DepositAmount, &b.Status,
		&b.SlipURL, &b.SlipTransRef, &b.SlipVerifiedAt, &b.SlipRawData, &b.CreatedAt, &b.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return b, ErrNotFound
	}
	return b, err
}

func (r *Repository) ListBookingsForSlotCheck(ctx context.Context, shopID string, branchID *string, start, end time.Time) ([]models.Booking, error) {
	q := `
		SELECT ` + bookingSelectCols + `
		FROM public.bookings
		WHERE shop_id = $1::uuid AND status <> 'cancelled' AND start_time >= $2 AND start_time <= $3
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
		WHERE shop_id = $1::uuid AND status <> 'cancelled' AND start_time < $2 AND end_time > $3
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

	assignedStaffID := p.StaffID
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

	qIns := `
		INSERT INTO public.bookings (
			shop_id, service_id, branch_id, staff_id,
			customer_name, customer_phone, customer_line_id, customer_notes,
			start_time, end_time, total_price, deposit_amount, status
		) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8, $9, $10, $11, $12, $13::public.booking_status)
		RETURNING ` + bookingSelectCols

	booking, err := scanBooking(tx.QueryRow(ctx, qIns,
		p.ShopID, p.ServiceID, resolvedBranchID, assignedStaffID,
		p.CustomerName, p.CustomerPhone, p.CustomerLineID, p.CustomerNotes,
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

func (r *Repository) ConfirmBookingWithSlipTx(ctx context.Context, bookingID, shopID string, slipURL *string, transRef string, raw json.RawMessage) error {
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

	_, err = tx.Exec(ctx, `
		UPDATE public.shops
		SET used_slips_this_month = COALESCE(used_slips_this_month, 0) + 1, updated_at = now()
		WHERE id = $1::uuid
	`, shopID)
	if err != nil {
		return err
	}

	return tx.Commit(ctx)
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

	b, err := scanBooking(r.pool.QueryRow(ctx, `
		INSERT INTO public.bookings (
			shop_id, service_id, branch_id, staff_id,
			customer_name, customer_phone, customer_line_id, customer_notes,
			start_time, end_time, total_price, deposit_amount, status
		) VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8, $9, $10, $11, $12, $13::public.booking_status)
		RETURNING `+bookingSelectCols,
		p.ShopID, p.ServiceID, resolvedBranchID, p.StaffID,
		p.CustomerName, p.CustomerPhone, p.CustomerLineID, p.CustomerNotes,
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

func (r *Repository) CreateBlockedSlot(ctx context.Context, shopID string, start, end time.Time, reason string) (models.Slot, error) {
	var sl models.Slot
	err := r.pool.QueryRow(ctx, `
		INSERT INTO public.slots (shop_id, start_time, end_time, reason, is_blocked)
		VALUES ($1::uuid, $2, $3, $4, true)
		RETURNING id::text, shop_id::text, start_time, end_time, reason, is_blocked, created_at
	`, shopID, start, end, reason).Scan(
		&sl.ID, &sl.ShopID, &sl.StartTime, &sl.EndTime, &sl.Reason, &sl.IsBlocked, &sl.CreatedAt,
	)
	return sl, err
}

func (r *Repository) DeleteBlockedSlot(ctx context.Context, slotID, shopID string) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM public.slots WHERE id = $1::uuid AND shop_id = $2::uuid`, slotID, shopID)
	return err
}

func (r *Repository) SaveService(ctx context.Context, id *string, shopID, title string, desc *string, durationMin int, price float64, deposit *float64, isActive bool) error {
	if id != nil && *id != "" {
		_, err := r.pool.Exec(ctx, `
			UPDATE public.services
			SET title = $1, description = $2, duration_min = $3, price = $4, deposit_amount = $5, is_active = $6, updated_at = now()
			WHERE id = $7::uuid AND shop_id = $8::uuid
		`, title, desc, durationMin, price, deposit, isActive, *id, shopID)
		return err
	}
	_, err := r.pool.Exec(ctx, `
		INSERT INTO public.services (shop_id, title, description, duration_min, price, deposit_amount, is_active, sort_order)
		VALUES ($1::uuid, $2, $3, $4, $5, $6, true, 99)
	`, shopID, title, desc, durationMin, price, deposit)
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
			    closed_days = $12, slot_interval_min = $13, line_notify_token = $14, updated_at = now()
			WHERE id = $15::uuid
		`, p.Name, p.LogoURL, p.Phone, p.PromptPayID, p.PromptPayName,
			p.DefaultDeposit, p.OpenTime, p.CloseTime,
			p.HasBreak, p.BreakStartTime, p.BreakEndTime,
			p.ClosedDays, p.SlotIntervalMin, p.LineNotifyToken, p.ShopID)
		return err
	}
	_, err := r.pool.Exec(ctx, `
		UPDATE public.shops
		SET name = $1, phone = $2, promptpay_id = $3, promptpay_name = $4,
		    default_deposit = $5, open_time = $6::time, close_time = $7::time,
		    has_break = $8, break_start_time = $9::time, break_end_time = $10::time,
		    closed_days = $11, slot_interval_min = $12, line_notify_token = $13, updated_at = now()
		WHERE id = $14::uuid
	`, p.Name, p.Phone, p.PromptPayID, p.PromptPayName,
		p.DefaultDeposit, p.OpenTime, p.CloseTime,
		p.HasBreak, p.BreakStartTime, p.BreakEndTime,
		p.ClosedDays, p.SlotIntervalMin, p.LineNotifyToken, p.ShopID)
	return err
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
	if plan == "" {
		plan = "professional"
	}
	maxBranches := -1
	if plan == "professional" {
		maxBranches = 2
	} else if plan == "business" {
		maxBranches = 5
	} else if plan == "basic" || plan == "free" {
		maxBranches = 1
	}

	if maxBranches > 0 {
		var count int
		if err := r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM public.branches WHERE shop_id = $1::uuid`, p.ShopID).Scan(&count); err != nil {
			return err
		}
		if count >= maxBranches {
			return fmt.Errorf("%w: แพ็กเกจ %s รองรับสูงสุด %d สาขา (กรุณาอัปเกรดแพ็กเกจเพื่อเพิ่มสาขา)", ErrPlanLimitReached, strings.Title(plan), maxBranches)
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
		if plan == "" {
			plan = "professional"
		}
		maxStaff := -1
		if plan == "professional" {
			maxStaff = 5
		} else if plan == "business" {
			maxStaff = 20
		} else if plan == "basic" || plan == "free" {
			maxStaff = 1
		}
		if maxStaff > 0 {
			var count int
			if err := tx.QueryRow(ctx, `SELECT COUNT(*) FROM public.staff WHERE shop_id = $1::uuid`, p.ShopID).Scan(&count); err != nil {
				return "", err
			}
			if count >= maxStaff {
				return "", fmt.Errorf("%w: แพ็กเกจ %s รองรับช่างสูงสุด %d ท่าน (กรุณาอัปเกรดแพ็กเกจเพื่อเพิ่มช่าง)", ErrPlanLimitReached, strings.Title(plan), maxStaff)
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
