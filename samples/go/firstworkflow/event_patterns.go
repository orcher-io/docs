package firstworkflow

import (
	"fmt"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// Shown in content/guides/core/events/patterns.mdx.

// [start:callback]
var OpenPayment = orcher.Task("open_payment",
	func(ctx orcher.TaskContext, reference string) (string, error) {
		// Open the payment at your provider, with this reference.
		return "pay_" + reference, nil
	})

var LookUpPayment = orcher.Task("look_up_payment",
	func(ctx orcher.TaskContext, paymentID string) (bool, error) {
		// Ask the provider if this payment was paid.
		fmt.Println("no webhook for", paymentID)
		return false, nil
	})

var CollectPayment = orcher.Workflow("collect_payment",
	func(ctx *orcher.WorkflowContext, orderID string) (string, error) {
		// The provider puts the reference in its webhook, so your handler
		// knows which workflow to send the event to.
		paymentID, err := ctx.ExecuteTask(OpenPayment, ctx.WorkflowID()).Get()
		if err != nil {
			return "", err
		}

		paid, arrived, err := ctx.WaitForEventWithTimeout[bool]("payment_settled", 15*time.Minute)
		if err == nil && !arrived {
			// No webhook came. That doesn't mean that nobody paid, so ask.
			paid, err = ctx.ExecuteTask(LookUpPayment, paymentID).Get()
		}
		if err != nil {
			return "", err
		}
		if paid {
			return "paid", nil
		}
		return "not paid", nil
	})

// [end:callback]

// [start:control]
var ImportBatch = orcher.Task("import_batch",
	func(ctx orcher.TaskContext, batch int) (bool, error) {
		fmt.Println("importing batch", batch)
		return true, nil
	})

var ImportAll = orcher.Workflow("import_all",
	func(ctx *orcher.WorkflowContext, batches int) (string, error) {
		for batch := range batches {
			control, _, err := ctx.WaitForEventWithTimeout[string]("control", 100*time.Millisecond)
			if err != nil {
				return "", err
			}
			for paused := control == "pause"; paused; {
				next, err := ctx.WaitForEvent[string]("control")
				if err != nil {
					return "", err
				}
				paused = next != "resume"
			}

			if _, err := ctx.ExecuteTask(ImportBatch, batch).Get(); err != nil {
				return "", err
			}
		}
		return fmt.Sprintf("%d batches imported", batches), nil
	})

// [end:control]
