package sse

import (
	"encoding/json"
	"slices"
	"sync"
	"time"
)

// Event represents a minimal, privacy-safe live update payload.
// Never include anonymous author identifiers, usernames, or private comment text here.
type Event struct {
	Type      string `json:"type"`
	ProfileID string `json:"profileId,omitempty"`
	ChatID    int64  `json:"chatId,omitempty"`
	// Mentioned is set only on the copy sent to a member the message tags.
	Mentioned bool   `json:"mentioned,omitempty"`
	At        string `json:"at"`
}

type client struct {
	ch       chan Event
	memberID string
}

type Hub struct {
	mu      sync.RWMutex
	clients map[*client]struct{}
}

func NewHub() *Hub {
	return &Hub{
		clients: make(map[*client]struct{}),
	}
}

func (h *Hub) Subscribe(memberID string) (<-chan Event, func()) {
	c := &client{
		ch:       make(chan Event, 32),
		memberID: memberID,
	}
	h.mu.Lock()
	h.clients[c] = struct{}{}
	h.mu.Unlock()

	cancel := func() {
		h.mu.Lock()
		if _, ok := h.clients[c]; ok {
			delete(h.clients, c)
			close(c.ch)
		}
		h.mu.Unlock()
	}
	return c.ch, cancel
}

func (h *Hub) Broadcast(eventType, profileID string) {
	h.send(Event{Type: eventType, ProfileID: profileID})
}

func (h *Hub) BroadcastChat(eventType string, messageID int64, mentionedMemberIDs ...string) {
	h.send(Event{Type: eventType, ChatID: messageID}, mentionedMemberIDs...)
}

func (h *Hub) send(ev Event, mentionedMemberIDs ...string) {
	ev.At = time.Now().UTC().Format(time.RFC3339)
	h.mu.RLock()
	defer h.mu.RUnlock()
	for c := range h.clients {
		ev.Mentioned = slices.Contains(mentionedMemberIDs, c.memberID)
		select {
		case c.ch <- ev:
		default:
			// Drop if client is stalled; client will refetch on next event/reconnect.
		}
	}
}

func (h *Hub) DisconnectMember(memberID string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for c := range h.clients {
		if c.memberID == memberID {
			delete(h.clients, c)
			close(c.ch)
		}
	}
}

func FormatSSE(ev Event) ([]byte, error) {
	b, err := json.Marshal(ev)
	if err != nil {
		return nil, err
	}
	return append(append([]byte("event: update\ndata: "), b...), []byte("\n\n")...), nil
}
