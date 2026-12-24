package firsttask

import (
	"context"
	"fmt"

	orcher "github.com/orcher-io/sdk-go"
)

// paymentProvider stands in for a payment provider's client.
type paymentProvider struct{}

func (paymentProvider) Charge(_ context.Context, cents int, key string) (string, error) {
	fmt.Printf("charge %d with key %s\n", cents, key)
	return "ch_" + key, nil
}

func (paymentProvider) FindPayout(_ context.Context, reference string) (string, bool, error) {
	fmt.Println("look up", reference)
	return "", false, nil
}

func (paymentProvider) PayOut(_ context.Context, cents int, reference string) (string, error) {
	fmt.Printf("pay out %d for %s\n", cents, reference)
	return "po_" + reference, nil
}

var provider paymentProvider

// [start:key]
type Order struct {
	ID    string `json:"id"`
	Cents int    `json:"cents"`
}

var ChargeOrder = orcher.Task("charge_order",
	func(ctx orcher.TaskContext, order Order) (string, error) {
		// The same on every attempt, because it comes from the order.
		key := "order-" + order.ID
		return provider.Charge(ctx, order.Cents, key)
	}).Retry(5)

// [end:key]

// [start:workflow-key]
type Donation struct {
	Key   string `json:"key"`
	Cents int    `json:"cents"`
}

var ChargeOnce = orcher.Task("charge_once",
	func(ctx orcher.TaskContext, donation Donation) (string, error) {
		return provider.Charge(ctx, donation.Cents, donation.Key)
	}).Retry(5)

var Donate = orcher.Workflow("donate",
	func(ctx *orcher.WorkflowContext, cents int) (string, error) {
		// The same each time this workflow is replayed.
		key := ctx.Random().UUID()
		return ctx.ExecuteTask(ChargeOnce, Donation{Key: key, Cents: cents}).Get()
	})

// [end:workflow-key]

// [start:look-up]
type Invoice struct {
	ID    string `json:"id"`
	Cents int    `json:"cents"`
}

var PaySeller = orcher.Task("pay_seller",
	func(ctx orcher.TaskContext, invoice Invoice) (string, error) {
		// An earlier attempt may have paid and then lost its worker.
		payoutID, found, err := provider.FindPayout(ctx, invoice.ID)
		if err != nil {
			return "", err
		}
		if found {
			return payoutID, nil
		}
		return provider.PayOut(ctx, invoice.Cents, invoice.ID)
	}).Retry(5)

// [end:look-up]
