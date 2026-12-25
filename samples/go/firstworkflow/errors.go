package firstworkflow

import (
	"errors"

	orcher "github.com/orcher-io/sdk-go"
)

// Shown in content/guides/core/error-handling/index.mdx.

// [start:handle]
var ChargeCustomer = orcher.Task("charge_customer",
	func(ctx orcher.TaskContext, card string) (string, error) {
		// Call your payment provider here. A network error is tried again.
		if card == "expired" {
			return "", orcher.NewNonRetryableError("CardDeclined", "the card has expired")
		}
		return "paid with " + card, nil
	}).Retry(5)

var PayOrder = orcher.Workflow("pay_order",
	func(ctx *orcher.WorkflowContext, card string) (string, error) {
		receipt, err := ctx.ExecuteTask(ChargeCustomer, card).Get()
		failed, ok := errors.AsType[*orcher.TaskFailedError](err)
		if ok && failed.ErrorType == "CardDeclined" {
			return "ask for another card", nil
		}
		return receipt, err
	})

// [end:handle]
