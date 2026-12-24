// Package receipts is the samples for content/guides/core/tasks/testing.mdx.
package receipts

import (
	"fmt"

	orcher "github.com/orcher-io/sdk-go"
)

// [start:define]
type Payment struct {
	Name  string `json:"name"`
	Cents int    `json:"cents"`
}

// ReceiptText is the logic: an ordinary function that needs nothing from Orcher.
func ReceiptText(name string, cents int) string {
	return fmt.Sprintf("Thanks, %s. You paid $%d.%02d.", name, cents/100, cents%100)
}

var SendReceipt = orcher.Task("send_receipt",
	func(ctx orcher.TaskContext, payment Payment) (string, error) {
		text := ReceiptText(payment.Name, payment.Cents)
		// Send the text here, and return the message's ID.
		fmt.Println(text)
		return "msg_1", nil
	})

var FinishOrder = orcher.Workflow("finish_order",
	func(ctx *orcher.WorkflowContext, payment Payment) (string, error) {
		messageID, err := ctx.ExecuteTask(SendReceipt, payment).Get()
		if err != nil {
			return "", err
		}
		return "done, " + messageID, nil
	})

// [end:define]
