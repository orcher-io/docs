package firstworkflow

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// An update that can be refused: content/guides/core/state-management/index.mdx.

// [start:workflow]
type Shipment struct {
	OrderID string `json:"order_id"`
	Address string `json:"address"`
}

var ChangeAddress = orcher.Update[string, string]("change_address", nil)

var HandToCourier = orcher.Task("hand_to_courier",
	func(ctx orcher.TaskContext, shipment Shipment) (string, error) {
		// Print the label and hand the parcel over here.
		return shipment.OrderID + " goes to " + shipment.Address, nil
	}).Retry(10)

var DeliverOrder = orcher.Workflow("deliver_order",
	func(ctx *orcher.WorkflowContext, order Shipment) (string, error) {
		isPacked := false
		err := ctx.RegisterUpdateHandler(ChangeAddress, func(address string) (string, error) {
			// Check first. An error here refuses the update.
			if isPacked {
				return "", errors.New("the parcel is already packed")
			}
			if strings.TrimSpace(address) == "" {
				return "", errors.New("an address is needed")
			}
			// Then change the state.
			order.Address = address
			return address, nil
		})
		if err != nil {
			return "", err
		}

		// The event carries no data, so its type is struct{}.
		_, packed, err := ctx.WaitForEventWithTimeout[struct{}]("packed", 48*time.Hour)
		if err != nil {
			return "", err
		}
		if !packed {
			return "not packed in time", nil
		}

		isPacked = true
		return ctx.ExecuteTask(HandToCourier, order).Get()
	})

// [end:workflow]

// [start:ask]
// RequestAddress is called by your website when the customer changes the address.
func RequestAddress(ctx context.Context, client *orcher.Client, workflowID, address string) string {
	handle := client.GetWorkflowHandle(DeliverOrder, workflowID)
	changed, err := handle.Update(ctx, ChangeAddress, address)
	if err != nil {
		// The workflow goes on as if nobody had asked.
		return fmt.Sprint("Not changed: ", err)
	}
	return "It now goes to " + changed
}

// ParcelPacked is called by your warehouse.
func ParcelPacked(ctx context.Context, client *orcher.Client, workflowID string) error {
	return client.GetWorkflowHandle(DeliverOrder, workflowID).SendEvent(ctx, "packed", struct{}{})
}

// [end:ask]
