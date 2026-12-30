package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"pawsoon/backend/internal/config"
	"pawsoon/backend/internal/db"
	"pawsoon/backend/internal/realtime"
	"pawsoon/backend/internal/services"
)

type Server struct {
	Cfg    config.Config
	Repo   *db.Repository
	R2     *services.R2Service
	Line   *services.LineService
	Stripe *services.StripeService
	Hub    *realtime.Hub
}

func writeJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}

func decodeJSON(r *http.Request, dst any) error {
	defer r.Body.Close()
	return json.NewDecoder(r.Body).Decode(dst)
}

func (s *Server) publishShopEvent(table, op, id, shopID, slug string, lineUserID *string, startTime *time.Time) {
	if s.Hub == nil {
		return
	}
	topics := []string{}
	if shopID != "" {
		topics = append(topics, "dashboard:"+shopID)
	}
	if slug != "" {
		topics = append(topics, "shop:"+slug+":meta")
		if startTime != nil {
			dateStr := startTime.In(services.BangkokLoc).Format("2006-01-02")
			topics = append(topics, fmt.Sprintf("shop:%s:slots:%s", slug, dateStr))
		}
	}
	if table == "bookings" && id != "" {
		topics = append(topics, "booking:"+id)
	}
	if lineUserID != nil && *lineUserID != "" {
		topics = append(topics, "portal:shops:"+*lineUserID)
	}
	ev := realtime.Event{
		Type:   table + ":" + op,
		Table:  table,
		Op:     op,
		ID:     id,
		ShopID: shopID,
		Slug:   slug,
	}
	if startTime != nil {
		ev.Date = startTime.In(services.BangkokLoc).Format("2006-01-02")
	}
	s.Hub.Publish(topics, ev)
}

func cleanClientIP(r *http.Request) string {
	if xff := r.Header.Get("CF-Connecting-IP"); xff != "" {
		return xff
	}
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		return strings.TrimSpace(parts[0])
	}
	return r.RemoteAddr
}

func trimOptional(p *string) *string {
	if p == nil {
		return nil
	}
	return trimPtr(*p)
}

func trimPtr(s string) *string {
	v := strings.TrimSpace(s)
	if v == "" {
		return nil
	}
	return &v
}
