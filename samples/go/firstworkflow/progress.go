package firstworkflow

import (
	"context"
	"fmt"

	orcher "github.com/orcher-io/sdk-go"
)

// Shown in content/guides/core/state-management/index.mdx.

// [start:workflow]
type Progress struct {
	Done  int `json:"done"`
	Total int `json:"total"`
}

var GetProgress = orcher.Query[struct{}, Progress]("progress", nil)

var ImportProduct = orcher.Task("import_product",
	func(ctx orcher.TaskContext, productID string) (bool, error) {
		// Fetch the product and save it here.
		fmt.Println("imported", productID)
		return true, nil
	})

var ImportProducts = orcher.Workflow("import_products",
	func(ctx *orcher.WorkflowContext, productIDs []string) (int, error) {
		done := 0
		err := ctx.RegisterQueryHandler(GetProgress, func(struct{}) (Progress, error) {
			return Progress{Done: done, Total: len(productIDs)}, nil
		})
		if err != nil {
			return 0, err
		}

		for _, productID := range productIDs {
			if _, err := ctx.ExecuteTask(ImportProduct, productID).Get(); err != nil {
				return 0, err
			}
			done++
		}
		return done, nil
	})

// [end:workflow]

// [start:ask]
func ShowProgress(ctx context.Context, client *orcher.Client, workflowID string) error {
	handle := client.GetWorkflowHandle(ImportProducts, workflowID)
	progress, err := handle.Query(ctx, GetProgress, struct{}{})
	if err != nil {
		return err
	}
	fmt.Println(progress.Done, "of", progress.Total)
	return nil
}

// [end:ask]
