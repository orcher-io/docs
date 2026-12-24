// Package orders is the definitions of content/guides/sdk/go/index.mdx.

// [start:tasks]
package orders

import orcher "github.com/orcher-io/sdk-go"

type Payment struct {
	OrderID     string `json:"order_id"`
	AmountCents int    `json:"amount_cents"`
}

// ChargePayment is tried at most three times.
var ChargePayment = orcher.Task("charge_payment",
	func(ctx orcher.TaskContext, payment Payment) (string, error) {
		// Call your payment provider here.
		return "ch_" + payment.OrderID, nil
	}).Retry(3)

var SendReceipt = orcher.Task("send_receipt",
	func(ctx orcher.TaskContext, chargeID string) (bool, error) {
		// Call your email provider here.
		ctx.Logger().Info("receipt sent", "charge", chargeID)
		return true, nil
	})

// [end:tasks]

// [start:definition]
type Order struct {
	ID          string `json:"id"`
	AmountCents int    `json:"amount_cents"`
}

var ProcessOrder = orcher.Workflow("process_order",
	func(ctx *orcher.WorkflowContext, order Order) (string, error) {
		chargeID, err := ctx.ExecuteTask(ChargePayment, Payment{OrderID: order.ID, AmountCents: order.AmountCents}).Get()
		if err != nil {
			return "", err
		}
		if _, err := ctx.ExecuteTask(SendReceipt, chargeID).Get(); err != nil {
			return "", err
		}
		return chargeID, nil
	})

// [end:definition]
