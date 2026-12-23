// Package refunds is the code that content/guides/sdk/go/testing.mdx tests.
package refunds

import (
	"errors"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// [start:workflow]
type Refund struct {
	OrderID     string `json:"order_id"`
	AmountCents int    `json:"amount_cents"`
}

var SendRefund = orcher.Task("send_refund",
	func(ctx orcher.TaskContext, refund Refund) (string, error) {
		if refund.AmountCents <= 0 {
			return "", orcher.NewNonRetryableError("InvalidAmount", "the amount must be above zero")
		}
		if err := ctx.HeartbeatWithDetails("sending"); err != nil {
			return "", err
		}
		return "re_" + refund.OrderID, nil
	}).Retry(3)

var GetStatus = orcher.Query("get_status",
	func(ctx *orcher.WorkflowContext, _ struct{}) (string, error) {
		status, _, err := ctx.GetState[string]("status")
		return status, err
	})

var RefundOrder = orcher.Workflow("refund_order",
	func(ctx *orcher.WorkflowContext, refund Refund) (string, error) {
		if refund.AmountCents > 10_000 {
			if err := ctx.SetState("status", "waiting for approval"); err != nil {
				return "", err
			}
			approved, arrived, err := ctx.WaitForEventWithTimeout[bool]("approved", 72*time.Hour)
			if err != nil {
				return "", err
			}
			if !arrived || !approved {
				return "refused", nil
			}
		}
		refundID, err := ctx.ExecuteTask(SendRefund, refund).Get()
		if _, failed := errors.AsType[*orcher.TaskFailedError](err); failed {
			return "by hand", nil
		}
		return refundID, err
	})

// [end:workflow]

var Counter = orcher.Actor("Counter")

var Increment = Counter.Operation("increment",
	func(ctx orcher.ActorContext, by int) (int, error) {
		return ctx.State().Update("n", func(n int) int { return n + by })
	})
