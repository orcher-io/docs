package firstworkflow

import (
	"context"
	"fmt"
	"strings"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// An agent that finds and orders a spare part: content/guides/use-cases/ai-agents.mdx.

type AgentStep struct {
	Action string `json:"action"` // "look_up" or "order"
	Text   string `json:"text"`
	Cents  int    `json:"cents"`
}

func askYourModel(_ context.Context, notes []string) (AgentStep, error) {
	// Stands in for your model. Send it the notes and the list of steps it may choose.
	if len(notes) == 1 || strings.HasPrefix(notes[0], "lost") {
		return AgentStep{Action: "look_up", Text: "Who has this pump in stock?"}, nil
	}
	if strings.HasPrefix(notes[len(notes)-1], "Refused") {
		return AgentStep{Action: "order", Text: "Sund, tomorrow", Cents: 90_000}, nil
	}
	return AgentStep{Action: "order", Text: "Nord, today", Cents: 240_000}, nil
}

// [start:model]
var ChooseStep = orcher.Task("choose_step",
	func(ctx orcher.TaskContext, notes []string) (AgentStep, error) {
		// The model reads all notes and answers with one step.
		step, err := askYourModel(ctx, notes)
		if err != nil {
			return AgentStep{}, err
		}
		fmt.Println("model:", step.Action, step.Text)
		ctx.RecordUsage(1200, 80).Cost(0.0048, "USD")
		return step, nil
	}).Retry(5)

// [end:model]

var LookUp = orcher.Task("look_up",
	func(ctx orcher.TaskContext, question string) (string, error) {
		// Search your suppliers here.
		fmt.Println("looked up:", question)
		return "Nord has it today for 2,400 euros. Sund has it tomorrow for 900.", nil
	}).Retry(3)

type PartOrder struct {
	OrderID string `json:"order_id"`
	Offer   string `json:"offer"`
}

var AskManager = orcher.Task("ask_manager",
	func(ctx orcher.TaskContext, order PartOrder) (bool, error) {
		// Send a message with two buttons here. They send the event with this order ID.
		fmt.Printf("%s: please approve %s\n", order.OrderID, order.Offer)
		return true, nil
	}).Retry(10)

// [start:order]
var OrderPart = orcher.Task("order_part",
	func(ctx orcher.TaskContext, order PartOrder) (string, error) {
		// Send the order ID along, so that the supplier takes a second try for the same order.
		fmt.Printf("%s: ordered from %s\n", order.OrderID, order.Offer)
		return "ordered from " + order.Offer, nil
	}).Retry(10)

// [end:order]

// [start:agent]
var FindPart = orcher.Workflow("find_part",
	func(ctx *orcher.WorkflowContext, problem string) (string, error) {
		notes := []string{problem}

		for number := 1; number <= 30; number++ {
			// 1. The model reads the notes and chooses one step.
			step, err := ctx.ExecuteTask(ChooseStep, notes).Get()
			if err != nil {
				return "", err
			}

			// 2. A question: find the answer, and let the model read it.
			if step.Action == "look_up" {
				answer, err := ctx.ExecuteTask(LookUp, step.Text).Get()
				if err != nil {
					return "", err
				}
				notes = append(notes, answer)
				continue
			}

			// 3. An order: over 1,000 euros, a manager must say yes within two hours.
			order := PartOrder{fmt.Sprintf("%s-%d", ctx.WorkflowID(), number), step.Text}
			if step.Cents > 100_000 {
				if _, err := ctx.ExecuteTask(AskManager, order).Get(); err != nil {
					return "", err
				}
				event := "approved-" + order.OrderID
				approved, _, err := ctx.WaitForEventWithTimeout[bool](event, 2*time.Hour)
				if err != nil {
					return "", err
				}
				if !approved {
					notes = append(notes, "Refused by the manager: "+order.Offer)
					continue
				}
			}
			return ctx.ExecuteTask(OrderPart, order).Get()
		}

		return "a person must take over", nil
	})

// [end:agent]
