package firstworkflow

import (
	"context"
	"fmt"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// Following a shipment by its updates: content/guides/use-cases/event-driven/index.mdx.

var AskCarrier = orcher.Task("ask_carrier",
	func(ctx orcher.TaskContext, shipmentID string) (bool, error) {
		// Open a case with the carrier: where is this box?
		fmt.Printf("%s: asked the carrier\n", shipmentID)
		return true, nil
	}).Retry(10)

var SendCustomsPapers = orcher.Task("send_customs_papers",
	func(ctx orcher.TaskContext, shipmentID string) (bool, error) {
		// Send the permits for this shipment to the customs office.
		fmt.Printf("%s: sent the papers to customs\n", shipmentID)
		return true, nil
	}).Retry(10)

var SendNewBox = orcher.Task("send_new_box",
	func(ctx orcher.TaskContext, shipmentID string) (bool, error) {
		// Order a new box. Send the shipment ID along, so that a second try
		// doesn't order two.
		fmt.Printf("%s: ordered a new box\n", shipmentID)
		return true, nil
	}).Retry(10)

var ReleaseVaccines = orcher.Task("release_vaccines",
	func(ctx orcher.TaskContext, shipmentID string) (bool, error) {
		// Tell the hospital that these vaccines are safe to use.
		fmt.Printf("%s: safe to use\n", shipmentID)
		return true, nil
	}).Retry(10)

// [start:track]
type Update struct {
	ID   string `json:"id"`
	Kind string `json:"kind"`
}

var TrackShipment = orcher.Workflow("track_shipment",
	func(ctx *orcher.WorkflowContext, shipmentID string) (string, error) {
		seen := map[string]bool{}
		silent := 0

		for silent < 3 {
			update, arrived, err := ctx.WaitForEventWithTimeout[Update]("update", 12*time.Hour)
			if err != nil {
				return "", err
			}

			// Nothing for half a day: ask where the box is, and go on waiting.
			if !arrived {
				silent++
				if _, err := ctx.ExecuteTask(AskCarrier, shipmentID).Get(); err != nil {
					return "", err
				}
				continue
			}
			silent = 0

			// The same update can come twice. Skip the second one.
			if seen[update.ID] {
				continue
			}
			seen[update.ID] = true

			switch update.Kind {
			case "held_at_customs":
				if _, err := ctx.ExecuteTask(SendCustomsPapers, shipmentID).Get(); err != nil {
					return "", err
				}
			case "too_warm":
				_, err := ctx.ExecuteTask(SendNewBox, shipmentID).Get()
				return "spoiled", err
			case "delivered":
				_, err := ctx.ExecuteTask(ReleaseVaccines, shipmentID).Get()
				return "delivered", err
			}
			// Other updates only show that the box is on its way.
		}

		_, err := ctx.ExecuteTask(SendNewBox, shipmentID).Get()
		return "lost", err
	})

// [end:track]

// [start:receive]
// ReceiveUpdate is called by your web server for every message from the
// carrier or the box.
func ReceiveUpdate(ctx context.Context, client *orcher.Client, shipmentID string, update Update) error {
	handle := client.GetWorkflowHandle(TrackShipment, shipmentID)
	return handle.SendEvent(ctx, "update", update)
}

// [end:receive]

var HoldTransfer = orcher.Task("hold_transfer",
	func(ctx orcher.TaskContext, transferID string) (bool, error) {
		// Tell the payment system to keep this money back.
		fmt.Printf("%s: held\n", transferID)
		return true, nil
	}).Retry(10)

var WarnCustomer = orcher.Task("warn_customer",
	func(ctx orcher.TaskContext, account string) (bool, error) {
		// Call the number that was on file before the password changed.
		fmt.Printf("%s: warned the customer\n", account)
		return true, nil
	}).Retry(10)

// [start:watch]
type Transfer struct {
	ID     string `json:"id"`
	Amount int    `json:"amount"`
}

// WatchAccount is started by your website when the password of an account changes.
var WatchAccount = orcher.Workflow("watch_account",
	func(ctx *orcher.WorkflowContext, account string) (string, error) {
		for {
			transfer, arrived, err := ctx.WaitForEventWithTimeout[Transfer]("transfer", time.Hour)
			if err != nil {
				return "", err
			}

			// An hour without a transfer: nothing to worry about.
			if !arrived {
				return "fine", nil
			}

			if transfer.Amount > 5000 {
				if _, err := ctx.ExecuteTask(HoldTransfer, transfer.ID).Get(); err != nil {
					return "", err
				}
				_, err := ctx.ExecuteTask(WarnCustomer, account).Get()
				return "held", err
			}
		}
	})

// [end:watch]
