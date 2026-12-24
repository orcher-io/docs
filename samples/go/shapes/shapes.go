// Package shapes is the samples for content/guides/core/workflows/patterns.mdx.
package shapes

import (
	"errors"
	"fmt"
	"strings"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

var TakePayment = orcher.Task("take_payment",
	func(ctx orcher.TaskContext, orderID string) (string, error) {
		fmt.Println("take_payment", orderID)
		return "pay_" + orderID, nil
	})

var ShipOrder = orcher.Task("ship_order",
	func(ctx orcher.TaskContext, reference string) (string, error) {
		fmt.Println("ship_order", reference)
		return "track_" + reference, nil
	})

var CheckStock = orcher.Task("check_stock",
	func(ctx orcher.TaskContext, orderID string) (bool, error) {
		fmt.Println("check_stock", orderID)
		return !strings.HasPrefix(orderID, "none"), nil
	})

var CheckAddress = orcher.Task("check_address",
	func(ctx orcher.TaskContext, orderID string) (bool, error) {
		fmt.Println("check_address", orderID)
		return true, nil
	})

var TellCustomer = orcher.Task("tell_customer",
	func(ctx orcher.TaskContext, message string) (bool, error) {
		fmt.Println("tell_customer", message)
		return true, nil
	})

// [start:sequence]
var PayThenShip = orcher.Workflow("pay_then_ship",
	func(ctx *orcher.WorkflowContext, orderID string) (string, error) {
		paymentID, err := ctx.ExecuteTask(TakePayment, orderID).Get()
		if err != nil {
			return "", err
		}
		return ctx.ExecuteTask(ShipOrder, paymentID).Get()
	})

// [end:sequence]

// [start:parallel]
var CheckOrder = orcher.Workflow("check_order",
	func(ctx *orcher.WorkflowContext, orderID string) (bool, error) {
		// Both tasks start now. Get waits for one of them.
		stock := ctx.ExecuteTask(CheckStock, orderID)
		address := ctx.ExecuteTask(CheckAddress, orderID)

		inStock, err := stock.Get()
		if err != nil {
			return false, err
		}
		addressOK, err := address.Get()
		if err != nil {
			return false, err
		}
		return inStock && addressOK, nil
	})

// [end:parallel]

// [start:branch]
var ShipIfInStock = orcher.Workflow("ship_if_in_stock",
	func(ctx *orcher.WorkflowContext, orderID string) (string, error) {
		inStock, err := ctx.ExecuteTask(CheckStock, orderID).Get()
		if err != nil {
			return "", err
		}
		if inStock {
			return ctx.ExecuteTask(ShipOrder, orderID).Get()
		}
		_, err = ctx.ExecuteTask(TellCustomer, orderID+" is delayed").Get()
		return "delayed", err
	})

// [end:branch]

// [start:loop]
var ShipAll = orcher.Workflow("ship_all",
	func(ctx *orcher.WorkflowContext, orderIDs []string) ([]string, error) {
		var shipped []string
		for _, orderID := range orderIDs {
			// The next order waits until this one is done.
			tracking, err := ctx.ExecuteTask(ShipOrder, orderID).Get()
			if err != nil {
				return nil, err
			}
			shipped = append(shipped, tracking)
		}
		return shipped, nil
	})

// [end:loop]

// [start:failure]
var ChargeSavedCard = orcher.Task("charge_saved_card",
	func(ctx orcher.TaskContext, orderID string) (string, error) {
		// Call your payment provider here.
		return "", errors.New("no card for " + orderID)
	}).Retry(3)

var ChargeOrAsk = orcher.Workflow("charge_or_ask",
	func(ctx *orcher.WorkflowContext, orderID string) (string, error) {
		paymentID, err := ctx.ExecuteTask(ChargeSavedCard, orderID).Get()
		if _, failed := errors.AsType[*orcher.TaskFailedError](err); failed {
			// All three attempts failed.
			_, err := ctx.ExecuteTask(TellCustomer, "please pay for "+orderID).Get()
			return "asked for another card", err
		}
		return paymentID, err
	})

// [end:failure]

// [start:wait]
var RefundIfApproved = orcher.Workflow("refund_if_approved",
	func(ctx *orcher.WorkflowContext, orderID string) (string, error) {
		approved, arrived, err := ctx.WaitForEventWithTimeout[bool]("refund_approved", 72*time.Hour)
		if err != nil {
			return "", err
		}
		if !arrived {
			// Nobody answered in three days.
			_, err := ctx.ExecuteTask(TellCustomer, "your refund for "+orderID+" is delayed").Get()
			return "no answer", err
		}
		if approved {
			return "refunded", nil
		}
		return "declined", nil
	})

// [end:wait]
