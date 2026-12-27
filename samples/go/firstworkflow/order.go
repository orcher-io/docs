// Package firstworkflow is the samples for content/guides/core/workflows/getting-started.mdx.
package firstworkflow

import (
	"context"
	"fmt"

	orcher "github.com/orcher-io/sdk-go"
)

// [start:define]
type Order struct {
	ID    string `json:"order_id"`
	Email string `json:"email"`
}

var ChargeCard = orcher.Task("charge_card",
	func(ctx orcher.TaskContext, order Order) (string, error) {
		// Call your payment provider here.
		return "ch_" + order.ID, nil
	}).Retry(3)

var SendReceipt = orcher.Task("send_receipt",
	func(ctx orcher.TaskContext, order Order) (bool, error) {
		// Send the email here.
		fmt.Println("receipt sent to", order.Email)
		return true, nil
	}).Retry(3)

var ProcessOrder = orcher.Workflow("process_order",
	func(ctx *orcher.WorkflowContext, order Order) (string, error) {
		chargeID, err := ctx.ExecuteTask(ChargeCard, order).Get()
		if err != nil {
			return "", err
		}

		// If the worker crashes here, the card isn't charged again.
		if _, err := ctx.ExecuteTask(SendReceipt, order).Get(); err != nil {
			return "", err
		}
		return chargeID, nil
	})

// [end:define]

// [start:start]
func startOrder(ctx context.Context, client *orcher.Client) error {
	handle, err := client.StartWorkflow(ctx, ProcessOrder, Order{ID: "42", Email: "maria@example.com"},
		orcher.StartWorkflowOptions{WorkflowID: "order-42", TaskQueue: "orders"})
	if err != nil {
		return err
	}

	chargeID, err := handle.Result(ctx)
	if err != nil {
		return err
	}
	fmt.Println("charged:", chargeID)
	return nil
}

// [end:start]
