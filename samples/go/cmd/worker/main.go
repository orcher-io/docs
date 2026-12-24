// [start:worker]
package main

import (
	"context"
	"log"
	"os/signal"
	"syscall"

	orcher "github.com/orcher-io/sdk-go"

	_ "shop/orders" // its workflows and tasks register themselves
)

func main() {
	// ctx ends on Ctrl+C or SIGTERM, which stops the worker.
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	worker, err := orcher.NewWorkerBuilder().
		ServerURL("http://localhost:50051").
		TaskQueue("orders").
		Build(ctx)
	if err != nil {
		log.Fatal(err)
	}
	if err := worker.Run(ctx); err != nil {
		log.Fatal(err)
	}
}

// [end:worker]
