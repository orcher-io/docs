package versioning

// [start:replay]
import (
	"testing"

	"github.com/orcher-io/sdk-go/orchertest"
)

// Replays every run saved by `orcher workflow export --out histories` against
// the workflows of this package. No engine is needed.
func TestOpenRunsReplay(t *testing.T) {
	report, err := orchertest.ReplayHistories("histories")
	if err != nil {
		t.Fatal(err)
	}
	report.AssertReplays(t)
}

// [end:replay]
