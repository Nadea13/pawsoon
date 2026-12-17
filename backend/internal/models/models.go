package models

import (
	"encoding/json"
	"time"
)

type Shop struct {
	ID                  string     `json:"id"`
	Slug                string     `json:"slug"`
	Name                string     `json:"name"`
	LogoURL             *string    `json:"logo_url"`
	Phone               *string    `json:"phone"`
	PromptPayID         string     `json:"promptpay_id"`
	PromptPayName       *string    `json:"promptpay_name"`
	DefaultDeposit      float64    `json:"default_deposit"`
	OpenTime            string     `json:"open_time"`
	CloseTime           string     `json:"close_time"`
	HasBreak            bool       `json:"has_break"`
	BreakStartTime      *string    `json:"break_start_time"`
	BreakEndTime        *string    `json:"break_end_time"`
	ClosedDays          []int      `json:"closed_days"`
	BranchName          *string    `json:"branch_name"`
	BranchAddress       *string    `json:"branch_address"`
	BranchPhone         *string    `json:"branch_phone"`
	SlotIntervalMin     int        `json:"slot_interval_min"`
	LineUserID          *string    `json:"line_user_id"`
	LineNotifyToken     *string    `json:"line_notify_token"`
	AdminPIN            string     `json:"-"`
	Plan                string     `json:"plan"`
	SubscriptionStatus  string     `json:"subscription_status"`
	StripeCustomerID    *string    `json:"stripe_customer_id"`
	StripeSubID         *string    `json:"stripe_subscription_id"`
	MonthlySlipQuota    int        `json:"monthly_slip_quota"`
	UsedSlipsThisMonth  int        `json:"used_slips_this_month"`
	CurrentPeriodEnd    *time.Time `json:"current_period_end"`
	IsActive            bool       `json:"is_active"`
	CreatedAt           time.Time  `json:"created_at"`
	UpdatedAt           time.Time  `json:"updated_at"`
}

type Branch struct {
	ID             string    `json:"id"`
	ShopID         string    `json:"shop_id"`
	Name           string    `json:"name"`
	Address        *string   `json:"address"`
	Phone          *string   `json:"phone"`
	PromptPayID    *string   `json:"promptpay_id"`
	PromptPayName  *string   `json:"promptpay_name"`
	OpenTime       *string   `json:"open_time"`
	CloseTime      *string   `json:"close_time"`
	HasBreak       bool      `json:"has_break"`
	BreakStartTime *string   `json:"break_start_time"`
	BreakEndTime   *string   `json:"break_end_time"`
	ClosedDays     []int     `json:"closed_days"`
	IsActive       bool      `json:"is_active"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

type StaffService struct {
	ID               string    `json:"id"`
	StaffID          string    `json:"staff_id"`
	ServiceID        string    `json:"service_id"`
	PriceOverride    *float64  `json:"price_override"`
	DurationOverride *int      `json:"duration_override"`
	CreatedAt        time.Time `json:"created_at"`
	Service          *Service  `json:"service,omitempty"`
}

type Staff struct {
	ID            string         `json:"id"`
	ShopID        string         `json:"shop_id"`
	BranchID      *string        `json:"branch_id"`
	Name          string         `json:"name"`
	Nickname      *string        `json:"nickname"`
	RoleTitle     *string        `json:"role_title"`
	AvatarURL     *string        `json:"avatar_url"`
	IsActive      bool           `json:"is_active"`
	CreatedAt     time.Time      `json:"created_at"`
	UpdatedAt     time.Time      `json:"updated_at"`
	Branch        *Branch        `json:"branch,omitempty"`
	StaffServices []StaffService `json:"staff_services,omitempty"`
}

type Service struct {
	ID            string    `json:"id"`
	ShopID        string    `json:"shop_id"`
	Title         string    `json:"title"`
	Description   *string   `json:"description"`
	DurationMin   int       `json:"duration_min"`
	Price         float64   `json:"price"`
	DepositAmount *float64  `json:"deposit_amount"`
	IsActive      bool      `json:"is_active"`
	SortOrder     int       `json:"sort_order"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

type Slot struct {
	ID        string    `json:"id"`
	ShopID    string    `json:"shop_id"`
	StartTime time.Time `json:"start_time"`
	EndTime   time.Time `json:"end_time"`
	Reason    *string   `json:"reason"`
	IsBlocked bool      `json:"is_blocked"`
	CreatedAt time.Time `json:"created_at"`
}

type Booking struct {
	ID             string          `json:"id"`
	ShopID         string          `json:"shop_id"`
	ServiceID      string          `json:"service_id"`
	BranchID       *string         `json:"branch_id"`
	StaffID        *string         `json:"staff_id"`
	CustomerName   string          `json:"customer_name"`
	CustomerPhone  string          `json:"customer_phone"`
	CustomerLineID *string         `json:"customer_line_id"`
	CustomerNotes  *string         `json:"customer_notes"`
	StartTime      time.Time       `json:"start_time"`
	EndTime        time.Time       `json:"end_time"`
	TotalPrice     float64         `json:"total_price"`
	DepositAmount  float64         `json:"deposit_amount"`
	Status         string          `json:"status"`
	SlipURL        *string         `json:"slip_url"`
	SlipTransRef   *string         `json:"slip_trans_ref"`
	SlipVerifiedAt *time.Time      `json:"slip_verified_at"`
	SlipRawData    json.RawMessage `json:"slip_raw_data"`
	CreatedAt      time.Time       `json:"created_at"`
	UpdatedAt      time.Time       `json:"updated_at"`

	// Compatibility relations matching existing frontend expectations
	Service  *Service `json:"service,omitempty"`
	Services *Service `json:"services,omitempty"`
	Shop     *Shop    `json:"shop,omitempty"`
	Shops    *Shop    `json:"shops,omitempty"`
	Branch   *Branch  `json:"branch,omitempty"`
	Staff    *Staff   `json:"staff,omitempty"`
}

type TimeSlotOption struct {
	StartTime         string `json:"startTime"`
	EndTime           string `json:"endTime"`
	DisplayTime       string `json:"displayTime"`
	IsAvailable       bool   `json:"isAvailable"`
	Reason            string `json:"reason,omitempty"`
	Capacity          int    `json:"capacity"`
	BookedCount       int    `json:"bookedCount"`
	RemainingCapacity int    `json:"remainingCapacity"`
}
