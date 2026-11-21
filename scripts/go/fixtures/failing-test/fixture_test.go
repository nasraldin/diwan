package fixture

import "testing"

func TestAnswerFailsOnPurpose(t *testing.T) {
	if got := Answer(); got != 42 {
		t.Fatalf("Answer() = %d, want 42 (this fixture fails on purpose)", got)
	}
}
