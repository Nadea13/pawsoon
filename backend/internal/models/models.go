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
	EnabledServices     []string   `json:"enabled_services"`
	LineUserID          *string    `json:"line_user_id"`
	LineNotifyToken     *string    `json:"line_notify_token"`
	AdminPIN            string     `json:"-"`
	Plan                string     `json:"plan"`
	SubscriptionStatus  string     `json:"subscription_status"`
	StripeCustomerID    *string    `json:"stripe_customer_id"`
	StripeSubID         *string    `json:"stripe_subscription_id"`
	MonthlySlipQuota     int        `json:"monthly_slip_quota"`
	UsedSlipsThisMonth   int        `json:"used_slips_this_month"`
	CreditBalance        int        `json:"credit_balance"`
	GraceUsedThisMonth   int        `json:"grace_used_this_month"`
	QuotaMonth           string     `json:"quota_month"`
	LowBalanceAlertMonth *string    `json:"-"`
	CurrentPeriodEnd     *time.Time `json:"current_period_end"`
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

type BookingPet struct {
	Name string `json:"name"`
	Type string `json:"type"`
	Size string `json:"size"`
}

type Service struct {
	ID             string             `json:"id"`
	ShopID         string             `json:"shop_id"`
	Title          string             `json:"title"`
	Description    *string            `json:"description"`
	ServiceType    string             `json:"service_type"`
	RoomCount      int                `json:"room_count"`
	MaxPets        int                `json:"max_pets"`
	PetCountPrices map[string]float64 `json:"pet_count_prices"`
	DurationMin    int                `json:"duration_min"`
	Price          float64            `json:"price"`
	DepositAmount  *float64           `json:"deposit_amount"`
	IsActive       bool               `json:"is_active"`
	SortOrder      int                `json:"sort_order"`
	CreatedAt      time.Time          `json:"created_at"`
	UpdatedAt      time.Time          `json:"updated_at"`
}

type Slot struct {
	ID        string    `json:"id"`
	ShopID    string    `json:"shop_id"`
	ServiceID *string   `json:"service_id"`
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
	BookingType    string          `json:"booking_type"`
	CheckInDate    *string         `json:"check_in_date"`
	CheckOutDate   *string         `json:"check_out_date"`
	Nights         int             `json:"nights"`
	PetName        *string         `json:"pet_name"`
	PetType        *string         `json:"pet_type"`
	PetSize        *string         `json:"pet_size"`
	PetCount       int             `json:"pet_count"`
	Pets           []BookingPet    `json:"pets"`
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

type BoardingRoomAvailability struct {
	ServiceID      string             `json:"service_id"`
	Title          string             `json:"title"`
	Description    *string            `json:"description"`
	Price          float64            `json:"price"`
	MaxPets        int                `json:"max_pets"`
	PetCountPrices map[string]float64 `json:"pet_count_prices"`
	DepositAmount  *float64           `json:"deposit_amount"`
	TotalRooms     int                `json:"total_rooms"`
	BookedRooms    int                `json:"booked_rooms"`
	BlockedRooms   int                `json:"blocked_rooms"`
	AvailableRooms int                `json:"available_rooms"`
	Nights         int                `json:"nights"`
	TotalPrice     float64            `json:"total_price"`
}

type CreditTopup struct {
	ID           string    `json:"id"`
	ShopID       string    `json:"shop_id"`
	PackID       string    `json:"pack_id"`
	Credits      int       `json:"credits"`
	AmountTHB    float64   `json:"amount_thb"`
	SlipURL      *string   `json:"slip_url"`
	SlipTransRef *string   `json:"slip_trans_ref"`
	Status       string    `json:"status"`
	CreatedAt    time.Time `json:"created_at"`
}

type BillingSummary struct {
	Plan                  string        `json:"plan"`
	SubscriptionStatus    string        `json:"subscription_status"`
	QuotaMonth            string        `json:"quota_month"`
	MonthlyQuota          int           `json:"monthly_quota"`
	UsedThisMonth         int           `json:"used_this_month"`
	MonthlyRemaining      int           `json:"monthly_remaining"`
	CreditBalance         int           `json:"credit_balance"`
	GraceLimit            int           `json:"grace_limit"`
	GraceUsed             int           `json:"grace_used"`
	GraceRemaining        int           `json:"grace_remaining"`
	TotalAutoRemaining    int           `json:"total_auto_remaining"`
	ROIDepositTotal       float64       `json:"roi_deposit_total"`
	ROIVerifiedCount      int           `json:"roi_verified_count"`
	SuggestPro            bool          `json:"suggest_pro"`
	PlatformPromptPayID   string        `json:"platform_promptpay_id"`
	PlatformPromptPayName string        `json:"platform_promptpay_name"`
	Topups                []CreditTopup `json:"topups"`
}
