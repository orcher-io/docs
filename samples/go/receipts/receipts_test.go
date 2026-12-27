package receipts

import (
	"testing"

	"github.com/orcher-io/sdk-go/orchertest"
)

// [start:logic]
func TestShowsTheAmountInDollars(t *testing.T) {
	if got := ReceiptText("Maria", 1205); got != "Thanks, Maria. You paid $12.05." {
		t.Errorf("got %q", got)
	}
}

// [end:logic]

// [start:workflow]
func TestReturnsTheMessageID(t *testing.T) {
	env := orchertest.NewTestWorkflowEnvironment()
	env.MockTask(SendReceipt).Returns("msg_test")

	result, err := env.ExecuteWorkflow(FinishOrder, Payment{Name: "Maria", Cents: 1205})
	if err != nil || result != "done, msg_test" {
		t.Fatalf("got %q, %v", result, err)
	}
}

// [end:workflow]
