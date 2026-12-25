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
	return handle.SendEvent(ctx, "decision", Decision{Approved: true, By: "ada"})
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
