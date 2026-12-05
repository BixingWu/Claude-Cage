package workbench

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestUpdatesAvailableOnlySurfacesClaudeToolsAndCaches(t *testing.T) {
	guestCalls := 0
	running := false
	s := &Server{
		guestUpdateRequired: true,
		updateCenterVMOpen:  func() bool { return running },
		updateCenterGuestCheck: func(ctx context.Context) (guestUpdateProbeResult, error) {
			guestCalls++
			return guestUpdateProbeResult{
				ClaudeDesktop: guestToolUpdate{Installed: true, Current: "1.20186.1", Latest: "1.20186.7", UpdateAvailable: true},
				ClaudeCode:    guestToolUpdate{Installed: true, Current: "2.1.334", Latest: "2.1.335", UpdateAvailable: true},
			}, nil
		},
	}

	// Simulate VM stopped: Update Center returns empty list without probing guest or upstream.
	recStopped := httptest.NewRecorder()
	s.updatesAvailable(recStopped, httptest.NewRequest(http.MethodGet, "/api/updates/available", nil))
	if recStopped.Code != http.StatusOK {
		t.Fatalf("expected 200 when stopped, got %d", recStopped.Code)
	}
	var stoppedSnap updateCenterSnapshot
	if err := json.Unmarshal(recStopped.Body.Bytes(), &stoppedSnap); err != nil {
		t.Fatalf("decode stopped response: %v", err)
	}
	if len(stoppedSnap.Items) != 0 || guestCalls != 0 {
		t.Fatalf("expected 0 items and 0 guest calls when stopped, got items=%+v calls=%d", stoppedSnap.Items, guestCalls)
	}

	// Simulate VM running: only claude-desktop and claude-code are returned (never components or upstream-cage).
	running = true
	rec := httptest.NewRecorder()
	s.updatesAvailable(rec, httptest.NewRequest(http.MethodGet, "/api/updates/available", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var snap updateCenterSnapshot
	if err := json.Unmarshal(rec.Body.Bytes(), &snap); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if len(snap.Items) != 2 {
		t.Fatalf("expected 2 items (claude-desktop + claude-code), got %+v", snap.Items)
	}
	if snap.Items[0].ID != "claude-desktop" || snap.Items[1].ID != "claude-code" {
		t.Fatalf("unexpected item order: %+v", snap.Items)
	}
	if guestCalls != 1 {
		t.Fatalf("expected 1 guest call, got %d", guestCalls)
	}

	// Second call within TTL hits cache without re-querying guest.
	rec2 := httptest.NewRecorder()
	s.updatesAvailable(rec2, httptest.NewRequest(http.MethodGet, "/api/updates/available", nil))
	if guestCalls != 1 {
		t.Fatalf("expected cached response, got guestCalls=%d", guestCalls)
	}

	// force=1 bypasses cache.
	rec3 := httptest.NewRecorder()
	s.updatesAvailable(rec3, httptest.NewRequest(http.MethodGet, "/api/updates/available?force=1", nil))
	if guestCalls != 2 {
		t.Fatalf("expected forced refresh, got guestCalls=%d", guestCalls)
	}

	// Invalidating clears cache cleanly.
	s.invalidateUpdateCenter()
	rec4 := httptest.NewRecorder()
	s.updatesAvailable(rec4, httptest.NewRequest(http.MethodGet, "/api/updates/available", nil))
	if guestCalls != 3 {
		t.Fatalf("expected refresh after invalidation, got guestCalls=%d", guestCalls)
	}
}

func TestUpdatesAvailableRetriesSoonAfterGuestFailure(t *testing.T) {
	calls := 0
	s := &Server{
		updateCenterVMOpen: func() bool { return true },
		updateCenterGuestCheck: func(ctx context.Context) (guestUpdateProbeResult, error) {
			calls++
			if calls == 1 {
				return guestUpdateProbeResult{}, errors.New("temporary timeout")
			}
			return guestUpdateProbeResult{
				ClaudeCode: guestToolUpdate{Installed: true, Current: "2.1.334", Latest: "2.1.335", UpdateAvailable: true},
			}, nil
		},
	}

	rec1 := httptest.NewRecorder()
	s.updatesAvailable(rec1, httptest.NewRequest(http.MethodGet, "/api/updates/available", nil))
	if rec1.Code != http.StatusOK || calls != 1 {
		t.Fatalf("first call: code=%d calls=%d", rec1.Code, calls)
	}

	// Simulate 2 minutes passing (well under 30m cache TTL, past 60s retry TTL).
	s.updateCenterMu.Lock()
	s.updateCenterCheckedAt = time.Now().Add(-2 * time.Minute)
	s.updateCenterMu.Unlock()

	rec2 := httptest.NewRecorder()
	s.updatesAvailable(rec2, httptest.NewRequest(http.MethodGet, "/api/updates/available", nil))
	if calls != 2 {
		t.Fatalf("expected retry after 2m failure window, got calls=%d", calls)
	}
	var snap updateCenterSnapshot
	if err := json.Unmarshal(rec2.Body.Bytes(), &snap); err != nil {
		t.Fatalf("decode snap: %v", err)
	}
	if len(snap.Items) != 1 || snap.Items[0].ID != "claude-code" || snap.Items[0].Latest != "2.1.335" {
		t.Fatalf("unexpected retry items: %+v", snap.Items)
	}
}
