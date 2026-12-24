// Package versioning is a workflow changed with ctx.Patched:
// content/guides/core/journaling/versioning.mdx.
package versioning

import orcher "github.com/orcher-io/sdk-go"

var CheckFraud = orcher.Task("check-fraud",
	func(ctx orcher.TaskContext, orderID string) (bool, error) {
		// Call your fraud service here.
		return orderID != "", nil
	})

var Charge = orcher.Task("charge",
	func(ctx orcher.TaskContext, orderID string) (string, error) {
		// Call your payment provider here.
		return "ch_" + orderID, nil
	})

// [start:patched]
var Checkout = orcher.Workflow("checkout",
	func(ctx *orcher.WorkflowContext, orderID string) (string, error) {
		// New: screen the order before charging it. Runs that were already
		// past this point when the change shipped keep the old path.
		if ctx.Patched("fraud-check") {
			if _, err := ctx.ExecuteTask(CheckFraud, orderID).Get(); err != nil {
				return "", err
			}
		}
		return ctx.ExecuteTask(Charge, orderID).Get()
	})

// [end:patched]
