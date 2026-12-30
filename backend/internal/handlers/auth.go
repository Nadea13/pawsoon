package handlers

import (
	"log/slog"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"pawsoon/backend/internal/auth"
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
		IDToken    string `json:"idToken"`
		LineUserID string `json:"lineUserId"`
	}
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Invalid JSON"})
		return
	}

	var resolvedLineUserID string
	idToken := strings.TrimSpace(req.IDToken)
	if idToken != "" {
		sub, err := s.Line.VerifyIDToken(r.Context(), idToken)
		if err != nil {
			slog.Warn("LINE ID token verification failed", "slug", slug, "error", err)
			writeJSON(w, http.StatusUnauthorized, map[string]any{"success": false, "error": "ไม่สามารถยืนยันตัวตน LINE ID Token ได้"})
			return
		}
		resolvedLineUserID = sub
	} else if strings.EqualFold(s.Cfg.Env, "production") {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"success": false, "error": "ต้องยืนยันตัวตนผ่าน LINE ID Token"})
		return
	} else {
		resolvedLineUserID = strings.TrimSpace(req.LineUserID)
		if resolvedLineUserID == "" {
			writeJSON(w, http.StatusBadRequest, map[string]any{"success": false, "error": "Missing LINE User ID"})
			return
		}
	}

	shop, err := s.Repo.GetShopBySlug(r.Context(), slug)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"success": false, "error": "ไม่พบร้านค้านี้"})
		return
	}

	if shop.LineUserID == nil || *shop.LineUserID == "" {
		if err := s.Repo.LinkShopLineUserID(r.Context(), shop.ID, resolvedLineUserID); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "error": "ไม่สามารถผูกบัญชี LINE ได้"})
			return
		}
		slog.Info("Shop linked with LINE account", "shopId", shop.ID, "slug", slug, "lineUserId", resolvedLineUserID)
	} else if *shop.LineUserID != resolvedLineUserID {
		slog.Warn("Unauthorized LINE login attempt", "shopId", shop.ID, "slug", slug, "attemptedLineUserId", resolvedLineUserID)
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
