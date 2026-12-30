// The worker: one workflow, two tasks and a durable timer between them.
package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

const taskQueue = "quickstart-go"

// [start:workflow]
// Tasks are where side effects go: call the payment API here.
var Charge = orcher.Task("charge",
	func(ctx orcher.TaskContext, orderID string) (string, error) {
		fmt.Println("charged", orderID)
		return "charged " + orderID, nil
	})

var Ship = orcher.Task("ship",
	func(ctx orcher.TaskContext, orderID string) (string, error) {
		fmt.Println("shipped", orderID)
		return "shipped " + orderID, nil
	})

// [start:hero]
var Order = orcher.Workflow("order",
	func(ctx *orcher.WorkflowContext, orderID string) (string, error) {
		charged, err := ctx.ExecuteTask(Charge, orderID).Get()
		if err != nil {
			return "", err
		}
		// A durable timer: the engine keeps it, so a worker
		// restart doesn't reset it.
		if err := ctx.Sleep(10 * time.Second); err != nil {
			return "", err
		}
		shipped, err := ctx.ExecuteTask(Ship, orderID).Get()
		if err != nil {
			return "", err
		}
		return charged + ", then " + shipped, nil
	})

// [end:hero]
// [end:workflow]

func main() {
	serverURL := os.Getenv("ORCHER_SERVER_URL")
	if serverURL == "" {
		serverURL = "http://localhost:50051"
	}
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	worker, err := orcher.NewWorkerBuilder().
		ServerURL(serverURL).
		Namespace("default").
		TaskQueue(taskQueue).
		Build(ctx)
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println("worker polling", taskQueue, "on", serverURL)
	if err := worker.Run(ctx); err != nil {
		log.Fatal(err)
	}
}
