// Package firsttask is the samples for content/guides/core/tasks/getting-started.mdx.
package firsttask

import (
	"fmt"
	"strings"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// [start:define]
type User struct {
	ID    string `json:"user_id"`
	Email string `json:"email"`
}

var SendWelcome = orcher.Task("send_welcome",
	func(ctx orcher.TaskContext, user User) (string, error) {
		if !strings.Contains(user.Email, "@") {
			// Trying again can't fix this, so the task fails at once.
			return "", orcher.NewNonRetryableError("InvalidEmail", "not an email address")
		}

		// The same on every attempt, so the provider can ignore a repeat.
		key := ctx.WorkflowID() + ":" + ctx.TaskID()

		// Call your email provider here, and pass it the key.
		fmt.Printf("welcome sent to %s (%s)\n", user.Email, key)
		return "msg_" + user.ID, nil
	}).Retry(5).Timeout(30 * time.Second)

// [end:define]

// [start:call]
var SignUp = orcher.Workflow("sign_up",
	func(ctx *orcher.WorkflowContext, user User) (string, error) {
		return ctx.ExecuteTask(SendWelcome, user).Get()
	})

// [end:call]
