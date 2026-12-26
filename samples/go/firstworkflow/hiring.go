package firstworkflow

import (
	"fmt"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// A process that takes weeks: content/guides/patterns/long-running/index.mdx.

type Message struct {
	To   string `json:"to"`
	Text string `json:"text"`
}

type LaptopOrder struct {
	Name  string `json:"name"`
	Model string `json:"model"`
}

var Tell = orcher.Task("tell",
	func(ctx orcher.TaskContext, message Message) (bool, error) {
		// Send an email, or a message in your office chat.
		fmt.Printf("to the %s: %s\n", message.To, message.Text)
		return true, nil
	}).Retry(20)

var OrderLaptop = orcher.Task("order_laptop",
	func(ctx orcher.TaskContext, order LaptopOrder) (bool, error) {
		// Use the name as the order reference, so that a second try doesn't order twice.
		fmt.Printf("ordered for %s: %s\n", order.Name, order.Model)
		return true, nil
	}).Retry(20)

var DaysUntilStart = orcher.Task("days_until_start",
	func(ctx orcher.TaskContext, name string) (int, error) {
		// Read the start date from your HR system. Return the days until then.
		return 21, nil
	}).Retry(20)

var CreateAccounts = orcher.Task("create_accounts",
	func(ctx orcher.TaskContext, name string) (bool, error) {
		// Create the email address, and give access to your tools.
		fmt.Println("accounts created for", name)
		return true, nil
	}).Retry(20)

// [start:hire]
const day = 24 * time.Hour

var NewHire = orcher.Workflow("new_hire",
	func(ctx *orcher.WorkflowContext, name string) (string, error) {
		// Send each message in turn, until the event arrives.
		ask := func(event string, wait time.Duration, messages ...Message) (string, bool, error) {
			for _, message := range messages {
				if _, err := ctx.ExecuteTask(Tell, message).Get(); err != nil {
					return "", false, err
				}
				answer, arrived, err := ctx.WaitForEventWithTimeout[string](event, wait)
				if arrived || err != nil {
					return answer, arrived, err
				}
			}
			return "", false, nil
		}

		// 1. Send the contract, and remind the new hire every 5 days.
		_, signed, err := ask("signed", 5*day,
			Message{"new hire", "Please sign your contract"},
			Message{"new hire", "We still need your signature"},
			Message{"new hire", "Last reminder"})
		if err != nil {
			return "", err
		}
		if !signed {
			return "not signed", nil
		}

		// 2. Ask the manager which laptop to order. After 2 days, ask the department head.
		question := "Which laptop does " + name + " need?"
		laptop, answered, err := ask("laptop", 2*day,
			Message{"manager", question}, Message{"department head", question})
		if err != nil {
			return "", err
		}
		if !answered {
			laptop = "standard"
		}
		if _, err := ctx.ExecuteTask(OrderLaptop, LaptopOrder{name, laptop}).Get(); err != nil {
			return "", err
		}

		// 3. Sleep until the first day.
		days, err := ctx.ExecuteTask(DaysUntilStart, name).Get()
		if err != nil {
			return "", err
		}
		if err := ctx.Sleep(time.Duration(days) * day); err != nil {
			return "", err
		}
		if _, err := ctx.ExecuteTask(CreateAccounts, name).Get(); err != nil {
			return "", err
		}

		// 4. A month later, remind the manager to talk to them.
		if err := ctx.Sleep(30 * day); err != nil {
			return "", err
		}
		reminder := name + " started a month ago. How is it going?"
		_, err = ctx.ExecuteTask(Tell, Message{"manager", reminder}).Get()
		return "settled in", err
	})

// [end:hire]
