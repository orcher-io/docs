// [start:client]
package main

import (
	"context"
	"fmt"
	"log"

	orcher "github.com/orcher-io/sdk-go"

	"shop/orders"
)

func main() {
	ctx := context.Background()
	client, err := orcher.NewClient(ctx, orcher.ClientConfig{ServerURL: "http://localhost:50051"})
	if err != nil {
		log.Fatal(err)
	}
	handle, err := client.StartWorkflow(ctx, orders.ProcessOrder,
		orders.Order{ID: "42", AmountCents: 1999},
		orcher.StartWorkflowOptions{WorkflowID: "order-42", TaskQueue: "orders"})
	if err != nil {
		log.Fatal(err)
	}
	chargeID, err := handle.Result(ctx) // a string, as ProcessOrder returns
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println("charged:", chargeID)
}

// [end:client]
