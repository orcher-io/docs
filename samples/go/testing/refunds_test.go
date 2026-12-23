package refunds

import (
	"errors"
	"testing"
	"time"

	orcher "github.com/orcher-io/sdk-go"
	"github.com/orcher-io/sdk-go/orchertest"
)

// [start:mocked]
func TestASmallRefundIsSent(t *testing.T) {
	env := orchertest.NewTestWorkflowEnvironment()
	env.MockTask(SendRefund).Returns("re_1")

	result, err := env.ExecuteWorkflow(RefundOrder, Refund{OrderID: "1", AmountCents: 500})
	if err != nil || result != "re_1" {
		t.Fatalf("got %q, %v", result, err)
	}
	if n := env.TaskCallCount(SendRefund); n != 1 {
		t.Errorf("the refund was sent %d times", n)
	}
}

// [end:mocked]

// [start:failure]
func TestARefundThatFailsIsLeftToAPerson(t *testing.T) {
	env := orchertest.NewTestWorkflowEnvironment()
	env.MockTask(SendRefund).FailsWith(errors.New("the bank is closed"))

	result, err := env.ExecuteWorkflow(RefundOrder, Refund{OrderID: "1", AmountCents: 500})
	if err != nil || result != "by hand" {
		t.Fatalf("got %q, %v", result, err)
	}
	if n := env.TaskCallCount(SendRefund); n != 3 {
		t.Errorf("tried %d times, want 3", n)
	}
}

// [end:failure]

// [start:events]
func TestALargeRefundWaitsForApproval(t *testing.T) {
	env := orchertest.NewTestWorkflowEnvironment()
	env.MockTask(SendRefund).WithFn(func(refund Refund) (string, error) { return "re_" + refund.OrderID, nil })

	handle, err := env.StartWorkflow(RefundOrder, Refund{OrderID: "7", AmountCents: 50_000}, orcher.StartWorkflowOptions{})
	if err != nil {
		t.Fatal(err)
	}
	if status, err := handle.Query(GetStatus, struct{}{}); err != nil || status != "waiting for approval" {
		t.Errorf("status %q, %v", status, err)
	}
	if err := handle.SendEvent("approved", true); err != nil {
		t.Fatal(err)
	}
	if result, err := handle.Result(); err != nil || result != "re_7" {
		t.Errorf("got %q, %v", result, err)
	}
}

// [end:events]

// [start:time]
func TestARefundNobodyApprovesIsRefused(t *testing.T) {
	env := orchertest.NewTestWorkflowEnvironment()
	before := env.CurrentTime()

	// Three days pass on the environment's clock, and none on yours.
	result, err := env.ExecuteWorkflow(RefundOrder, Refund{OrderID: "7", AmountCents: 50_000})
	if err != nil || result != "refused" {
		t.Fatalf("got %q, %v", result, err)
	}
	if waited := env.CurrentTime().Sub(before); waited != 72*time.Hour {
		t.Errorf("waited %v", waited)
	}
}

// [end:time]

// [start:task]
func TestSendRefund(t *testing.T) {
	ctx, probe := orchertest.NewTestTaskContext().Context(t.Context()).Attempt(2).Build()

	id, err := orchertest.RunTask(ctx, SendRefund, Refund{OrderID: "1", AmountCents: 500})
	if err != nil || id != "re_1" {
		t.Fatalf("got %q, %v", id, err)
	}
	if n := probe.HeartbeatCount(); n != 1 {
		t.Errorf("%d heartbeats", n)
	}

	_, err = orchertest.RunTask(ctx, SendRefund, Refund{OrderID: "1"})
	if failure, ok := errors.AsType[*orcher.ApplicationError](err); !ok || failure.ErrorType != "InvalidAmount" {
		t.Errorf("got %v", err)
	}
}

// [end:task]

// [start:actor]
func TestIncrement(t *testing.T) {
	counter := orchertest.NewTestActor(Counter, "page-1")
	if err := counter.SetState("n", 40); err != nil {
		t.Fatal(err)
	}
	if n, err := counter.Invoke(Increment, 2); err != nil || n != 42 {
		t.Errorf("got %d, %v", n, err)
	}
}

// [end:actor]
