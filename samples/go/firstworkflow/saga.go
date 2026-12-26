package firstworkflow

import (
	"errors"
	"fmt"

	orcher "github.com/orcher-io/sdk-go"
)

// Undoing finished steps: content/guides/patterns/saga/index.mdx.

type MarketOrder struct {
	ID      string   `json:"id"`
	Sellers []string `json:"sellers"`
}

// Parcel is what one seller sends for an order.
type Parcel struct {
	OrderID string `json:"order_id"`
	Seller  string `json:"seller"`
}

var HoldPayment = orcher.Task("hold_payment",
	func(ctx orcher.TaskContext, orderID string) (bool, error) {
		// Ask the bank to set the money aside, with the order ID as the reference.
		fmt.Printf("%s: payment held\n", orderID)
		return true, nil
	}).Retry(5)

var CapturePayment = orcher.Task("capture_payment",
	func(ctx orcher.TaskContext, orderID string) (bool, error) {
		// Take the money that is on hold.
		fmt.Printf("%s: payment taken\n", orderID)
		return true, nil
	}).Retry(5)

var CancelPayment = orcher.Task("cancel_payment",
	func(ctx orcher.TaskContext, orderID string) (bool, error) {
		// Look up the payment by order ID. Release the hold, or refund the money
		// if it was taken. If there is no payment, that's fine.
		fmt.Printf("%s: payment cancelled\n", orderID)
		return true, nil
	}).Retry(20)

// [start:stock]
var ReserveStock = orcher.Task("reserve_stock",
	func(ctx orcher.TaskContext, parcel Parcel) (bool, error) {
		// Ask the seller to reserve the items, and send the order ID along.
		if parcel.Seller == "sold-out" {
			return false, errors.New("sold out")
		}
		fmt.Printf("%s: stock reserved at %s\n", parcel.OrderID, parcel.Seller)
		return true, nil
	}).Retry(5)

var ReleaseStock = orcher.Task("release_stock",
	func(ctx orcher.TaskContext, parcel Parcel) (bool, error) {
		// Release by order ID. If nothing is reserved, that's fine.
		fmt.Printf("%s: stock released at %s\n", parcel.OrderID, parcel.Seller)
		return true, nil
	}).Retry(20)

// [end:stock]

var BookCourier = orcher.Task("book_courier",
	func(ctx orcher.TaskContext, parcel Parcel) (bool, error) {
		fmt.Printf("%s: courier booked for %s\n", parcel.OrderID, parcel.Seller)
		return true, nil
	}).Retry(5)

var CancelCourier = orcher.Task("cancel_courier",
	func(ctx orcher.TaskContext, parcel Parcel) (bool, error) {
		fmt.Printf("%s: courier cancelled for %s\n", parcel.OrderID, parcel.Seller)
		return true, nil
	}).Retry(20)

// [start:saga]
var MarketplaceOrder = orcher.Workflow("marketplace_order",
	func(ctx *orcher.WorkflowContext, order MarketOrder) (string, error) {
		var saga orcher.Saga

		// 1. Set the money aside. First say how to undo the step, then do it.
		saga.AddCompensation("cancel payment", func() (bool, error) {
			return ctx.ExecuteTask(CancelPayment, order.ID).Get()
		})
		if _, err := saga.AddStep(ctx.ExecuteTask(HoldPayment, order.ID).Get).Execute(); err != nil {
			return "", err
		}

		// 2. Every seller reserves the items, and gets a courier.
		for _, seller := range order.Sellers {
			parcel := Parcel{OrderID: order.ID, Seller: seller}
			saga.AddCompensation("release stock at "+seller, func() (bool, error) {
				return ctx.ExecuteTask(ReleaseStock, parcel).Get()
			})
			if _, err := saga.AddStep(ctx.ExecuteTask(ReserveStock, parcel).Get).Execute(); err != nil {
				return "", err // the steps before this one are undone by now
			}

			saga.AddCompensation("cancel courier for "+seller, func() (bool, error) {
				return ctx.ExecuteTask(CancelCourier, parcel).Get()
			})
			if _, err := saga.AddStep(ctx.ExecuteTask(BookCourier, parcel).Get).Execute(); err != nil {
				return "", err
			}
		}

		// 3. Everything is in place. Take the money.
		if _, err := saga.AddStep(ctx.ExecuteTask(CapturePayment, order.ID).Get).Execute(); err != nil {
			return "", err
		}
		saga.Commit()
		return "ordered", nil
	})

// [end:saga]
