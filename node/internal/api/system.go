package api

import (
	"context"

	systemv1 "node/internal/gen/app/system/v1"
)

// System answers SystemService as `GET /v1/health` does today (apps/server/src/routes/system.ts):
// OK when the database is up and migrated to what this build ships, UNAVAILABLE otherwise.
type System struct {
	// Version is the node's release.
	Version string
	// Migrated reports whether the database answers and has every migration of this build.
	Migrated func(context.Context) bool
}

// GetHealth reports the node's health; it never fails, so a probe can always read it.
func (s *System) GetHealth(ctx context.Context, _ *systemv1.GetHealthRequest) (*systemv1.GetHealthResponse, error) {
	if s.Migrated != nil && s.Migrated(ctx) {
		return &systemv1.GetHealthResponse{
			Status: systemv1.HealthStatus_HEALTH_STATUS_OK, Database: systemv1.DatabaseState_DATABASE_STATE_UP, Version: s.Version,
		}, nil
	}
	return &systemv1.GetHealthResponse{
		Status: systemv1.HealthStatus_HEALTH_STATUS_UNAVAILABLE, Database: systemv1.DatabaseState_DATABASE_STATE_DOWN, Version: s.Version,
	}, nil
}
