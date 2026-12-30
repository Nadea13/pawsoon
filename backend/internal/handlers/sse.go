package handlers

import (
	"fmt"
	"net/http"
	"strings"
	"time"

	"pawsoon/backend/internal/auth"
)

func (s *Server) StreamEvents(w http.ResponseWriter, r *http.Request) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "Streaming unsupported", http.StatusInternalServerError)
		return
	}

	rawTopics := strings.TrimSpace(r.URL.Query().Get("topics"))
	var topics []string
	for _, t := range strings.Split(rawTopics, ",") {
		t = strings.TrimSpace(t)
		if t == "" {
			continue
		}
		// Require valid auth session for dashboard topics when slug is provided
		if strings.HasPrefix(t, "dashboard:") {
			slug := strings.TrimSpace(r.URL.Query().Get("slug"))
			if slug != "" && !auth.IsAuthenticated(r, slug, s.Cfg.JWTSecret) {
				writeJSON(w, http.StatusUnauthorized, map[string]any{"error": "Unauthorized dashboard stream"})
				return
			}
		}
		topics = append(topics, t)
	}

	if len(topics) == 0 {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Missing topics"})
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache, no-transform")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")

	sub := s.Hub.Subscribe(topics)
	defer s.Hub.Unsubscribe(sub)

	// Send initial connected frame
	_, _ = fmt.Fprintf(w, "event: connected\ndata: {\"ok\":true}\n\n")
	flusher.Flush()

	heartbeat := time.NewTicker(25 * time.Second)
	defer heartbeat.Stop()

	ctx := r.Context()
	for {
		select {
		case <-ctx.Done():
			return
		case <-heartbeat.C:
			_, _ = fmt.Fprintf(w, "event: ping\ndata: {}\n\n")
			flusher.Flush()
		case payload, open := <-sub.Ch:
			if !open {
				return
			}
			_, _ = fmt.Fprintf(w, "event: update\ndata: %s\n\n", payload)
			flusher.Flush()
		}
	}
}
