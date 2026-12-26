package firsttask

import (
	"context"
	"fmt"

	orcher "github.com/orcher-io/sdk-go"
)

// paymentService stands in for the client of the payment service.
type paymentService struct{}

func (paymentService) Refund(_ context.Context, cents int, key, requestID string) (string, error) {
	fmt.Printf("X-Request-Id: %s, refund %d with key %s\n", requestID, cents, key)
	return "re_" + key, nil
}

var payments paymentService

// [start:log]
type ReturnedItem struct {
	OrderID string `json:"order_id"`
	Cents   int    `json:"cents"`
}

var RefundCustomer = orcher.Task("refund_customer",
	func(ctx orcher.TaskContext, item ReturnedItem) (string, error) {
		// This logger adds workflow_id, run_id, task, task_id and attempt to each line.
		log := ctx.Logger()
		log.Info("asking for the refund", "cents", item.Cents)

		// The payment service gets the workflow ID too, and logs it.
		refundID, err := payments.Refund(ctx, item.Cents, "refund-"+item.OrderID, ctx.WorkflowID())
		if err != nil {
			return "", err
		}

		log.Info("refund accepted", "refund_id", refundID)
		return refundID, nil
	}).Retry(5)

// [end:log]
