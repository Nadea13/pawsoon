package realtime

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
)

type pgNotifyPayload struct {
	Table      string  `json:"table"`
	Op         string  `json:"op"`
	ID         string  `json:"id"`
	ShopID     *string `json:"shop_id"`
	Slug       *string `json:"slug"`
	LineUserID *string `json:"line_user_id"`
	Date       *string `json:"date"`
}

// OnDemandListener opens a direct Postgres LISTEN connection only when at least 1 SSE client is connected,
// allowing Neon PostgreSQL to auto-suspend cleanly during idle periods.
type OnDemandListener struct {
	directURL string
	hub       *Hub
	mu        sync.Mutex
	cancel    context.CancelFunc
}

func NewOnDemandListener(directURL string) *OnDemandListener {
	l := &OnDemandListener{directURL: directURL}
	l.hub = NewHub(l.handleActiveChange)
	return l
}

func (l *OnDemandListener) Hub() *Hub {
	return l.hub
}

func (l *OnDemandListener) Stop() {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.cancel != nil {
		l.cancel()
		l.cancel = nil
	}
}

func (l *OnDemandListener) handleActiveChange(_ bool) {
	l.mu.Lock()
	defer l.mu.Unlock()

	active := l.hub.SubscriberCount() > 0
	if active {
		if l.cancel != nil || l.directURL == "" {
			return
		}
		ctx, cancel := context.WithCancel(context.Background())
		l.cancel = cancel
		go l.listenLoop(ctx)
	} else {
		if l.cancel != nil {
			l.cancel()
			l.cancel = nil
		}
	}
}

func (l *OnDemandListener) listenLoop(ctx context.Context) {
	backoff := time.Second
	for {
		if ctx.Err() != nil {
			return
		}
		if err := l.runOnce(ctx); err != nil && ctx.Err() == nil {
			slog.Warn("postgres LISTEN disconnected, retrying", "error", err, "backoff", backoff)
			select {
			case <-ctx.Done():
				return
			case <-time.After(backoff):
			}
			if backoff < 15*time.Second {
				backoff *= 2
			}
		} else {
			backoff = time.Second
		}
	}
}

func (l *OnDemandListener) runOnce(ctx context.Context) error {
	conn, err := pgx.Connect(ctx, l.directURL)
	if err != nil {
		return fmt.Errorf("connect direct postgres: %w", err)
	}
	defer conn.Close(context.Background())

	if _, err := conn.Exec(ctx, "LISTEN qflow_events"); err != nil {
		return fmt.Errorf("LISTEN qflow_events: %w", err)
	}
	slog.Info("on-demand Postgres LISTEN qflow_events active")

	for {
		notif, err := conn.WaitForNotification(ctx)
		if err != nil {
			return err
		}

		var p pgNotifyPayload
		if err := json.Unmarshal([]byte(notif.Payload), &p); err != nil {
			continue
		}

		topics := buildTopicsFromPayload(p)
		ev := Event{
			Type:  p.Table + ":" + p.Op,
			Table: p.Table,
			Op:    p.Op,
			ID:    p.ID,
		}
		if p.ShopID != nil {
			ev.ShopID = *p.ShopID
		}
		if p.Slug != nil {
			ev.Slug = *p.Slug
		}
		if p.Date != nil {
			ev.Date = *p.Date
		}
		l.hub.Publish(topics, ev)
	}
}

func buildTopicsFromPayload(p pgNotifyPayload) []string {
	var topics []string
	if p.ShopID != nil && *p.ShopID != "" {
		topics = append(topics, "dashboard:"+*p.ShopID)
	}
	if p.Slug != nil && *p.Slug != "" {
		topics = append(topics, "shop:"+*p.Slug+":meta")
		if p.Date != nil && *p.Date != "" {
			topics = append(topics, fmt.Sprintf("shop:%s:slots:%s", *p.Slug, *p.Date))
		}
		if p.Table == "slots" && (p.Date == nil || *p.Date == "") {
			topics = append(topics, "shop:"+*p.Slug+":slots")
		}
	}
	if p.Table == "bookings" && p.ID != "" {
		topics = append(topics, "booking:"+p.ID)
	}
	if p.Table == "shops" && p.LineUserID != nil && *p.LineUserID != "" {
		topics = append(topics, "portal:shops:"+*p.LineUserID)
	}
	return topics
}
