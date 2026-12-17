package realtime

import (
	"testing"
	"time"
)

func TestHubPubSubAndOnActiveCallbacks(t *testing.T) {
	events := make(chan bool, 4)
	hub := NewHub(func(active bool) {
		events <- active
	})

	sub := hub.Subscribe([]string{"shop:demo:meta", "booking:123"})
	select {
	case active := <-events:
		if !active {
			t.Fatal("expected active=true when first subscriber joins")
		}
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for active=true")
	}

	hub.Publish([]string{"other:topic"}, Event{Type: "ignored"})
	select {
	case <-sub.Ch:
		t.Fatal("did not expect message for unsubscribed topic")
	default:
	}

	hub.Publish([]string{"booking:123"}, Event{Type: "bookings:UPDATE", ID: "123"})
	select {
	case msg := <-sub.Ch:
		if len(msg) == 0 {
			t.Fatal("expected non-empty JSON event")
		}
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for matching event")
	}

	hub.Unsubscribe(sub)
	select {
	case active := <-events:
		if active {
			t.Fatal("expected active=false when last subscriber leaves")
		}
	case <-time.After(time.Second):
		t.Fatal("timed out waiting for active=false")
	}
}
