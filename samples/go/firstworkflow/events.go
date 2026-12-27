package firstworkflow

import (
	"context"

	orcher "github.com/orcher-io/sdk-go"
)

// Shown in content/guides/core/events/receiving-events.mdx.

// [start:wait]
type Decision struct {
	Approved bool   `json:"approved"`
	By       string `json:"by"`
}

var ApproveExpense = orcher.Workflow("approve_expense",
	func(ctx *orcher.WorkflowContext, expenseID string) (string, error) {
		decision, err := ctx.WaitForEvent[Decision]("decision")
		if err != nil {
			return "", err
		}

		if !decision.Approved {
			return expenseID + " rejected by " + decision.By, nil
		}
		return expenseID + " approved by " + decision.By, nil
	})

// [end:wait]

// [start:send]
func SendDecision(ctx context.Context, client *orcher.Client, workflowID string) error {
	handle := client.GetWorkflowHandle(ApproveExpense, workflowID)
	return handle.SendEvent(ctx, "decision", Decision{Approved: true, By: "maria"})
}

// [end:send]

// [start:chain]
var ApproveLargeExpense = orcher.Workflow("approve_large_expense",
	func(ctx *orcher.WorkflowContext, expenseID string) (string, error) {
		for _, name := range []string{"manager_decision", "finance_decision"} {
			decision, err := ctx.WaitForEvent[Decision](name)
			if err != nil {
				return "", err
			}
			if !decision.Approved {
				return expenseID + " rejected by " + decision.By, nil
			}
		}
		return expenseID + " approved", nil
	})

// [end:chain]

// [start:child]
var ChargeOrder = orcher.Task("charge_order",
	func(ctx orcher.TaskContext, orderID string) (string, error) {
		return "ch_" + orderID, nil
	})

var PrepareOrder = orcher.Workflow("prepare_order",
	func(ctx *orcher.WorkflowContext, orderID string) (string, error) {
		// Reserve the stock here, then hold the parcel until the money is in.
		chargeID, err := ctx.WaitForEvent[string]("paid")
		if err != nil {
			return "", err
		}
		return orderID + " sent, paid with " + chargeID, nil
	})

var SellOrder = orcher.Workflow("sell_order",
	func(ctx *orcher.WorkflowContext, orderID string) (string, error) {
		// Starting the child doesn't wait for it, so both go on side by side.
		child, err := ctx.StartChildWorkflow(PrepareOrder, orderID).Get()
		if err != nil {
			return "", err
		}

		chargeID, err := ctx.ExecuteTask(ChargeOrder, orderID).Get()
		if err != nil {
			return "", err
		}
		if err := child.SendEvent("paid", chargeID); err != nil {
			return "", err
		}

		return child.Result()
	})

// [end:child]
