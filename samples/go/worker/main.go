// The samples for content/guides/sdk/go/worker.mdx.

// [start:main]
package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"

	orcher "github.com/orcher-io/sdk-go"
)

var Greet = orcher.Workflow("greet",
	func(ctx *orcher.WorkflowContext, name string) (string, error) { return "Hello, " + name, nil })

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	worker, err := orcher.NewWorkerBuilder().
		ServerURL("http://localhost:50051").
		Namespace("default").
		TaskQueue("greetings").
		APIKey(os.Getenv("ORCHER_API_KEY")).
		Build(ctx)
	if err != nil {
		log.Fatal(err)
	}
	if err := worker.Run(ctx); err != nil {
		log.Fatal(err)
	}
}

// [end:main]
