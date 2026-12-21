// Package planner decides one transition. It does not change the cluster.
package planner

type Action string

const (
	Wait          Action = "wait"
	Hold          Action = "hold"
	Reject        Action = "reject"
	Drain         Action = "drain"
	Stop          Action = "stop"
	Start         Action = "start"
	Promote       Action = "promote"
	RejectAndStop Action = "reject-and-stop"
	Restore       Action = "start-last-good"
	Degraded      Action = "degraded"
)

type Snapshot struct {
	Desired, Running, LastGood, Rejected string
	Approved, CapacityKnown, Fresh       bool
	// AvailableMiB is post-replacement capacity after other use and the reserve.
	AvailableMiB, PeakMiB int64
	// Ready includes an inference probe matching the running revision.
	// Drained means admission is closed and zero requests remain.
	Ready, Failed, Drained bool
}

func Plan(s Snapshot) Action {
	// Days 23-27: implement the remaining transitions and edge cases.
	// Never start a second worker while the previous one owns the slot.
	if s.Desired == s.Running && s.Ready && s.LastGood == s.Desired {
		return Hold
	}
	return Wait
}
