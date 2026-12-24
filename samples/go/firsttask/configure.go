package firsttask

import (
	"fmt"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// [start:configure]
var BuildReport = orcher.Task("build_report",
	func(ctx orcher.TaskContext, month string) (string, error) {
		fmt.Printf("attempt %d for %s\n", ctx.Attempt(), month)
		// Build the report here.
		return "reports/" + month + ".pdf", nil
	}).RetryPolicy(orcher.RetryPolicy{
	MaxAttempts:        5,
	InitialInterval:    2 * time.Second,
	MaxInterval:        time.Minute,
	BackoffCoefficient: 2,
}).Timeout(10 * time.Minute)

// [end:configure]

// [start:override]
var PreviewReport = orcher.Workflow("preview_report",
	func(ctx *orcher.WorkflowContext, month string) (string, error) {
		return ctx.ExecuteTask(BuildReport, month).
			Timeout(30 * time.Second).
			QueueTimeout(10 * time.Second).
			Get()
	})

// [end:override]

// [start:long]
var ImportRows = orcher.Task("import_rows",
	func(ctx orcher.TaskContext, rows []string) (int, error) {
		for i, row := range rows {
			if ctx.IsCancelled() {
				// Clean up here, then stop.
				return i, orcher.ErrTaskCanceled
			}
			// Write the row here.
			fmt.Println("row", row)
			if err := ctx.HeartbeatWithDetails(i + 1); err != nil {
				return i, err
			}
		}
		return len(rows), nil
	}).Timeout(time.Hour)

// [end:long]
