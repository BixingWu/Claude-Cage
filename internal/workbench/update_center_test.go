package workbench

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/Lee-xeo/Claude-Cage/internal/appupdate"
)

func TestUpdatesAvailableAggregatesAndCaches(t *testing.T) {
	appCalls := 0
	guestCalls := 0
	s := &Server{
		guestUpdateRequired: true,
		updateCenterAppCheck: func(ctx context.Context) (appupdate.State, error) {
			appCalls++
			return appupdate.State{
				Phase:          "available",
				CurrentVersion: "0.2.4",
				LatestVersion:  "0.2.5",
			}, nil
		},
		updateCenterGuestCheck: func(ctx context.Context) (guestUpdateProbeResult, error) {
			guestCalls++
			return guestUpdateProbeResult{
				ClaudeDesktop: guestToolUpdate{Installed: true, Current: "1.20186.1", Latest: "1.20186.7", UpdateAvailable: true},
				ClaudeCode:    guestToolUpdate{Installed: true, Current: "2.1.334", Latest: "2.1.335", UpdateAvailable: true},
			}, nil
		},
	}

	// Simulate VM stopped: only components + upstream-cage should be returned.
	req := httptest.NewRequest(http.MethodGet, "/api/updates/available", nil)
	rec := httptest.NewRecorder()
	s.updatesAvailable(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	var snap updateCenterSnapshot
	if err := json.Unmarshal(rec.Body.Bytes(), &snap); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if len(snap.Items) != 2 {
		t.Fatalf("expected 2 items (components + upstream-cage), got %+v", snap.Items)
	}
	if snap.Items[0].ID != "components" || snap.Items[1].ID != "upstream-cage" {
		t.Fatalf("unexpected item order: %+v", snap.Items)
	}
	if snap.Items[1].URL != "https://github.com/Lee-xeo/Claude-Cage/releases/tag/v0.2.5" {
		t.Fatalf("unexpected release URL: %q", snap.Items[1].URL)
	}
	if appCalls != 1 || guestCalls != 0 {
		t.Fatalf("unexpected call counts: app=%d guest=%d", appCalls, guestCalls)
	}

	// Second call within TTL hits cache without re-querying upstream.
	rec2 := httptest.NewRecorder()
	s.updatesAvailable(rec2, httptest.NewRequest(http.MethodGet, "/api/updates/available", nil))
	if appCalls != 1 {
		t.Fatalf("expected cached response, got appCalls=%d", appCalls)
	}

	// force=1 bypasses cache.
	rec3 := httptest.NewRecorder()
	s.updatesAvailable(rec3, httptest.NewRequest(http.MethodGet, "/api/updates/available?force=1", nil))
	if appCalls != 2 {
		t.Fatalf("expected forced refresh, got appCalls=%d", appCalls)
	}

	// Invalidating clears cache cleanly.
	s.invalidateUpdateCenter()
	s.guestUpdateRequired = false
	rec4 := httptest.NewRecorder()
	s.updatesAvailable(rec4, httptest.NewRequest(http.MethodGet, "/api/updates/available", nil))
	if appCalls != 3 {
		t.Fatalf("expected refresh after invalidation, got appCalls=%d", appCalls)
	}
	var snap4 updateCenterSnapshot
	if err := json.Unmarshal(rec4.Body.Bytes(), &snap4); err != nil {
		t.Fatalf("decode snap4: %v", err)
	}
	if len(snap4.Items) != 1 || snap4.Items[0].ID != "upstream-cage" {
		t.Fatalf("expected only upstream-cage after components synced, got %+v", snap4.Items)
	}
}

func TestUpdatesAvailableRetriesSoonAfterUpstreamFailure(t *testing.T) {
	calls := 0
	s := &Server{
		updateCenterAppCheck: func(ctx context.Context) (appupdate.State, error) {
			calls++
			if calls == 1 {
				return appupdate.State{}, errors.New("temporary timeout")
			}
			return appupdate.State{
				Phase:          "available",
				CurrentVersion: "0.2.5",
				LatestVersion:  "0.2.6",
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
		t.Fatalf("expected retry after failed upstream check, got calls=%d", calls)
	}
	var snap updateCenterSnapshot
	if err := json.Unmarshal(rec2.Body.Bytes(), &snap); err != nil {
		t.Fatalf("decode snap: %v", err)
	}
	if len(snap.Items) != 1 || snap.Items[0].Latest != "0.2.6" {
		t.Fatalf("expected upstream 0.2.6 after recovery, got %+v", snap.Items)
	}
}
