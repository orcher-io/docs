package firstworkflow

import (
	"context"
	"errors"

	orcher "github.com/orcher-io/sdk-go"
)

// Shown in content/guides/core/error-handling/error-codes.mdx.

// [start:start]
func PlaceOrder(ctx context.Context, client *orcher.Client, order Order) (string, error) {
	_, err := client.StartWorkflow(ctx, ProcessOrder, order, orcher.StartWorkflowOptions{
		WorkflowID: "order-" + order.ID,
		TaskQueue:  "orders",
	})
	taken, ok := errors.AsType[*orcher.WorkflowError](err)
	if ok && taken.Code == orcher.CodeWorkflowAlreadyExists {
		return "order already placed", nil
	}
	if err != nil {
		return "", err
	}
	return "order placed", nil
}

// [end:start]
