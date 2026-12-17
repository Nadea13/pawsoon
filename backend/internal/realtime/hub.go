package realtime

import (
	"encoding/json"
	"log/slog"
	"sync"
)

type Event struct {
	Type    string `json:"type"`
	Table   string `json:"table,omitempty"`
	Op      string `json:"op,omitempty"`
	ID      string `json:"id,omitempty"`
	ShopID  string `json:"shop_id,omitempty"`
	Slug    string `json:"slug,omitempty"`
	Date    string `json:"date,omitempty"`
	Topic   string `json:"topic,omitempty"`
}

type Subscriber struct {
	Topics map[string]bool
	Ch     chan []byte
}

type Hub struct {
	mu          sync.RWMutex
	subscribers map[*Subscriber]struct{}
	onActive    func(active bool)
	isListening bool
}

func NewHub(onActive func(active bool)) *Hub {
	return &Hub{
		subscribers: make(map[*Subscriber]struct{}),
		onActive:    onActive,
	}
}

func (h *Hub) Subscribe(topics []string) *Subscriber {
	tMap := make(map[string]bool, len(topics))
	for _, t := range topics {
		if t != "" {
			tMap[t] = true
		}
	}
	sub := &Subscriber{
		Topics: tMap,
		Ch:     make(chan []byte, 32),
	}

	h.mu.Lock()
	wasEmpty := len(h.subscribers) == 0
	h.subscribers[sub] = struct{}{}
	if wasEmpty && h.onActive != nil && !h.isListening {
		h.isListening = true
		go h.onActive(true)
	}
	h.mu.Unlock()

	return sub
}

func (h *Hub) Unsubscribe(sub *Subscriber) {
	h.mu.Lock()
	if _, exists := h.subscribers[sub]; exists {
		delete(h.subscribers, sub)
		close(sub.Ch)
	}
	isEmpty := len(h.subscribers) == 0
	if isEmpty && h.onActive != nil && h.isListening {
		h.isListening = false
		go h.onActive(false)
	}
	h.mu.Unlock()
}

func (h *Hub) SubscriberCount() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.subscribers)
}

func (h *Hub) Publish(topics []string, ev Event) {
	if len(topics) == 0 {
		return
	}
	payload, err := json.Marshal(ev)
	if err != nil {
		slog.Error("failed to marshal SSE event", "error", err)
		return
	}

	h.mu.RLock()
	defer h.mu.RUnlock()

	for sub := range h.subscribers {
		matched := false
		for _, t := range topics {
			if sub.Topics[t] {
				matched = true
				break
			}
		}
		if !matched {
			continue
		}
		select {
		case sub.Ch <- payload:
		default:
			// Drop oldest or skip if slow client buffer is full
		}
	}
}
