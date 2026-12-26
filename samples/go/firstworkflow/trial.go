package firstworkflow

import (
	"fmt"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// A workflow that runs for two weeks: content/guides/patterns/long-running/index.mdx.

// [start:trial]
const day = 24 * time.Hour

type Email struct {
	To   string `json:"to"`
	Text string `json:"text"`
}

var SendEmail = orcher.Task("send_email",
	func(ctx orcher.TaskContext, email Email) (bool, error) {
		// Send the email here.
		fmt.Printf("to %s: %s\n", email.To, email.Text)
		return true, nil
	}).Retry(5)

var CloseTrial = orcher.Task("close_trial",
	func(ctx orcher.TaskContext, address string) (bool, error) {
		// Move the account to the free plan here.
		fmt.Printf("trial of %s closed\n", address)
		return true, nil
	}).Retry(20)

var FreeTrial = orcher.Workflow("free_trial",
	func(ctx *orcher.WorkflowContext, address string) (string, error) {
		messages := []struct {
			text string
			days time.Duration
		}{
			{"Welcome! Your trial lasts 14 days.", 7},
			{"You have a week left.", 6},
			{"Your trial ends tomorrow.", 1},
		}
		for _, m := range messages {
			if _, err := ctx.ExecuteTask(SendEmail, Email{address, m.text}).Get(); err != nil {
				return "", err
			}

			// Wait until the customer picks a plan, or the days have passed.
			plan, arrived, err := ctx.WaitForEventWithTimeout[string]("upgraded", m.days*day)
			if err != nil || arrived {
				return plan, err
			}
		}

		_, err := ctx.ExecuteTask(CloseTrial, address).Get()
		return "free", err
	})

// [end:trial]
