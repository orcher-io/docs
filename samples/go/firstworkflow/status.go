package firstworkflow

import (
	"context"
	"fmt"

	orcher "github.com/orcher-io/sdk-go"
)

// Shown in content/guides/core/workflows/lifecycle.mdx.

// [start:status]
func ShowOrder(ctx context.Context, client *orcher.Client, workflowID string) error {
	handle := client.GetWorkflowHandle(ProcessOrder, workflowID)
	run, err := handle.Describe(ctx)
	if err != nil {
		return err
	}

	fmt.Println("status:", run.Status)
	if run.Status == orcher.StatusRunning {
		fmt.Printf("waiting for: %d tasks, %d timers\n", run.PendingTasks, run.PendingTimers)
	}
	return nil
}

// [end:status]
