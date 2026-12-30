package firstworkflow

import (
	"cmp"
	"context"
	"fmt"
	"os"
	"os/signal"
	"syscall"

	orcher "github.com/orcher-io/sdk-go"
)

// The worker of a food delivery company: content/guides/operations/workers/creating-a-worker.mdx.

var PayMeal = orcher.Task("pay_meal",
	func(ctx orcher.TaskContext, orderID string) (bool, error) {
		// Call your payment provider here, with the order ID as the idempotency key.
		fmt.Println(orderID + ": meal paid")
		return true, nil
	}).Retry(5)

var TellRestaurant = orcher.Task("tell_restaurant",
	func(ctx orcher.TaskContext, orderID string) (bool, error) {
		fmt.Println(orderID + ": restaurant told")
		return true, nil
	}).Retry(10)

var SendCourier = orcher.Task("send_courier",
	func(ctx orcher.TaskContext, orderID string) (bool, error) {
		fmt.Println(orderID + ": courier sent")
		return true, nil
	}).Retry(10)

// [start:worker]
var DeliverMeal = orcher.Workflow("deliver_meal",
	func(ctx *orcher.WorkflowContext, orderID string) (bool, error) {
		if _, err := ctx.ExecuteTask(PayMeal, orderID).Get(); err != nil {
			return false, err
		}
		if _, err := ctx.ExecuteTask(TellRestaurant, orderID).Get(); err != nil {
			return false, err
		}
		return ctx.ExecuteTask(SendCourier, orderID).Get()
	})

func RunMealWorker() error {
	// When this program is asked to stop, ctx ends.
	ctx, cancel := signal.NotifyContext(context.Background(), syscall.SIGTERM)
	defer cancel()

	worker, err := orcher.NewWorkerBuilder().
		ServerURL(cmp.Or(os.Getenv("ORCHER_SERVER_URL"), "http://localhost:50051")).
		TaskQueue("meals").
		Build(ctx)
	if err != nil {
		return err
	}

	// Take work until then, and finish the work in hand before it returns.
	return worker.Run(ctx)
}

// [end:worker]
