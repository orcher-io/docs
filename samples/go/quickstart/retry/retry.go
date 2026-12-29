// Package retry is step 5 of the quickstart: the task ship fails twice, and is
// retried.
package retry

import (
	"errors"
	"fmt"

	orcher "github.com/orcher-io/sdk-go"
)

// [start:ship]
var Ship = orcher.Task("ship",
	func(ctx orcher.TaskContext, orderID string) (string, error) {
		if ctx.Attempt() < 3 {
			fmt.Println("attempt", ctx.Attempt(), "to ship", orderID, "failed")
			return "", errors.New("the carrier doesn't answer") // import "errors" at the top
		}
		fmt.Println("shipped", orderID)
		return "shipped " + orderID, nil
	})

// [end:ship]
