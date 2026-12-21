package planner

import "testing"

func TestPlan(t *testing.T) {
	change := Snapshot{Desired: "v2", Running: "v1", LastGood: "v1", Ready: true,
		Approved: true, CapacityKnown: true, Fresh: true, PeakMiB: 12288, AvailableMiB: 21504}
	slot := change
	slot.Running, slot.Ready = "", false
	starting := slot
	starting.Running = "v2"
	broken := starting
	broken.Desired, broken.Running, broken.Failed = "broken", "broken", true
	rejected := change
	rejected.Desired, rejected.Rejected = "broken", "broken"
	tests := []struct {
		name  string
		state Snapshot
		edit  func(*Snapshot)
		want  Action
	}{
		{"unknown", change, func(s *Snapshot) { s.CapacityKnown = false }, Wait},
		{"unapproved", change, func(s *Snapshot) { s.Approved = false }, Reject},
		{"oversize", change, func(s *Snapshot) { s.PeakMiB = 23552 }, Reject},
		{"replace", change, nil, Drain},
		{"drained", change, func(s *Snapshot) { s.Drained = true }, Stop},
		{"empty", slot, nil, Start},
		{"starting", starting, nil, Wait},
		{"verified", starting, func(s *Snapshot) { s.Ready = true }, Promote},
		{"stable", change, func(s *Snapshot) { s.Desired = "v1" }, Hold},
		{"broken", broken, nil, RejectAndStop},
		{"restore", rejected, func(s *Snapshot) { s.Ready = false; s.Running = "" }, Restore},
		{"blocked", rejected, nil, Hold},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := tt.state
			if tt.edit != nil {
				tt.edit(&s)
			}
			if got := Plan(s); got != tt.want {
				t.Fatalf("Plan(%+v) = %q, want %q", s, got, tt.want)
			}
		})
	}
}
