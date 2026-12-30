package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"pawsoon/backend/internal/auth"
	"pawsoon/backend/internal/config"
	"pawsoon/backend/internal/db"
	"pawsoon/backend/internal/handlers"
	"pawsoon/backend/internal/realtime"
	"pawsoon/backend/internal/services"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo})))

	cfg := config.Load()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := db.NewPool(ctx, cfg.DatabaseURL)
	if err != nil {
		slog.Error("database initialization failed", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

	repo := db.NewRepository(pool)
	r2 := services.NewR2Service(ctx, cfg)
	lineSvc := services.NewLineService(cfg)
	stripeSvc := services.NewStripeService(cfg)
	listener := realtime.NewOnDemandListener(cfg.DatabaseDirectURL)
	defer listener.Stop()

	srv := &handlers.Server{
		Cfg:    cfg,
		Repo:   repo,
		R2:     r2,
		Line:   lineSvc,
		Stripe: stripeSvc,
		Hub:    listener.Hub(),
	}

	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)

	origins := []string{"http://localhost:3000"}
	for _, o := range strings.Split(cfg.FrontendURL, ",") {
		o = strings.TrimSpace(strings.TrimRight(o, "/"))
		if o != "" && o != "http://localhost:3000" {
			origins = append(origins, o)
		}
	}

	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   origins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-Requested-With"},
		ExposedHeaders:   []string{"Link"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	r.Route("/api/v1", func(r chi.Router) {
		r.Get("/health", srv.Health)
		r.Get("/events", srv.StreamEvents)
		r.Get("/slips/view", srv.ViewSlip)

		// Auth routes
		r.Post("/auth/{slug}/pin", srv.VerifyPin)
		r.Post("/auth/{slug}/liff", srv.VerifyLiff)
		r.Get("/auth/{slug}/session", srv.CheckSession)
		r.Post("/auth/{slug}/logout", srv.Logout)

		// Portal & Public Shop routes
		r.Get("/shops", srv.ListShops)
		r.Post("/shops", srv.CreateShop)
		r.Get("/shops/{slug}", srv.GetPublicShop)
		r.Get("/shops/{slug}/slots", srv.GetAvailableSlots)
		r.Get("/shops/{slug}/boarding-availability", srv.GetBoardingAvailability)
		r.Post("/shops/{slug}/bookings", srv.CreateBooking)
		r.Get("/shops/{slug}/bookings/search", srv.SearchBookings)

		// Public Booking routes
		r.Get("/bookings/{id}", srv.GetBooking)
		r.Post("/bookings/{id}/verify-slip", srv.VerifySlipAndConfirm)
		r.Post("/bookings/{id}/expire", srv.ExpireBooking)

		// Protected Shop Delete & Dashboard routes
		r.Group(func(pr chi.Router) {
			pr.Use(auth.RequireMerchantAuth(cfg.JWTSecret))
			pr.Delete("/shops/{slug}", srv.DeleteShop)

			pr.Route("/dashboard/{slug}", func(dr chi.Router) {
				dr.Get("/overview", srv.GetDashboardOverview)
				dr.Patch("/bookings/{id}/status", srv.UpdateBookingStatus)
				dr.Post("/bookings/manual", srv.CreateManualBooking)
				dr.Post("/slots", srv.CreateBlockedSlot)
				dr.Delete("/slots/{id}", srv.DeleteBlockedSlot)
				dr.Post("/services", srv.SaveService)
				dr.Delete("/services/{id}", srv.DeleteService)
				dr.Post("/branches", srv.SaveBranch)
				dr.Delete("/branches/{id}", srv.DeleteBranch)
				dr.Post("/staff", srv.SaveStaff)
				dr.Delete("/staff/{id}", srv.DeleteStaff)
				dr.Patch("/settings", srv.UpdateShopSettings)
				dr.Patch("/branch-legacy", srv.UpdateLegacyBranch)
				dr.Post("/logo", srv.UploadLogo)
				dr.Get("/billing/summary", srv.GetBillingSummary)
				dr.Post("/billing/topup/checkout", srv.CreateTopupCheckout)
				dr.Post("/billing/topup/verify-slip", srv.VerifyTopupSlip)
			})
		})

		// Billing (PawSoon Pro) & Webhooks
		r.Post("/billing/pro/checkout", srv.CreateProCheckout)
		r.Post("/billing/pro/portal", srv.CreateProPortal)
		r.Post("/billing/pro/sync", srv.SyncProSession)
		r.Post("/webhooks/stripe", srv.StripeWebhook)

		r.Get("/webhooks/line", srv.LineWebhookHealth)
		r.Post("/webhooks/line", srv.LineWebhook)
	})

	httpServer := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           r,
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		slog.Info("PawSoon Go API server starting", "port", cfg.Port, "env", cfg.Env)
		if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("server error", "error", err)
			os.Exit(1)
		}
	}()

	<-ctx.Done()
	slog.Info("shutting down PawSoon Go API server")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = httpServer.Shutdown(shutdownCtx)
}
