package handlers

import (
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5"
	"qflow/backend/internal/auth"
)

func (s *Server) VerifyPin(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	var req struct {
		Pin string `json:"pin"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}

	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	if !auth.VerifyPIN(req.Pin, shop.AdminPIN) {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"success": false, "error": "รหัส PIN ไม่ถูกต้อง"})
		return
	}

	if err := auth.SetSessionCookie(w, s.Cfg, slug); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "ไม่สามารถสร้าง Session ได้"})
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

func (s *Server) VerifyLiff(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	var req struct {
		LineUserID string `json:"lineUserId"`
	}
	if err := decodeJSON(r, &req); err != nil || req.LineUserID == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Missing LINE User ID"})
		return
	}

	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	if shop.LineUserID == nil || *shop.LineUserID == "" {
		if err := s.Repo.LinkShopLineUserID(r.Context(), shop.ID, req.LineUserID); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "ไม่สามารถผูกบัญชี LINE ได้"})
			return
		}
		slog.Info("Shop linked with LINE account", "shopId", shop.ID, "slug", slug, "lineUserId", req.LineUserID)
	} else if *shop.LineUserID != req.LineUserID {
		slog.Warn("Unauthorized LINE login attempt", "shopId", shop.ID, "slug", slug, "attemptedLineUserId", req.LineUserID)
		writeJSON(w, http.StatusForbidden, map[string]any{"success": false, "error": "บัญชี LINE นี้ไม่ใช่ผู้ดูแลของร้านนี้"})
		return
	}

	if err := auth.SetSessionCookie(w, s.Cfg, slug); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "ไม่สามารถสร้าง Session ได้"})
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}

func (s *Server) CheckSession(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	ok := auth.IsAuthenticated(r, slug, s.Cfg.JWTSecret)
	writeJSON(w, http.StatusOK, map[string]any{"isAuthenticated": ok})
}

func (s *Server) Logout(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	auth.ClearSessionCookie(w, s.Cfg, slug)
	writeJSON(w, http.StatusOK, map[string]any{"success": true})
}
