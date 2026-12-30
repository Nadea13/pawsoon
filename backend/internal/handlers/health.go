package handlers

import (
	"context"
	"net/http"
	"time"
)

func (s *Server) Health(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()

	if err := s.Repo.Ping(ctx); err != nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]any{
			"status":  "unhealthy",
			"db":      "down",
			"error":   err.Error(),
			"service": "pawsoon-go-api",
		})
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"status":         "ok",
		"db":             "connected",
		"sseSubscribers": s.Hub.SubscriberCount(),
		"service":        "pawsoon-go-api",
	})
}
