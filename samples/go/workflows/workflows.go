// Package workflows is the samples for content/guides/sdk/go/workflows.mdx.
package workflows

import (
	"errors"
	"fmt"
	"log/slog"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// [start:define]
type Order struct {
	ID    string `json:"id"`
	Email string `json:"email"`
}

type Receipt struct {
	OrderID  string `json:"order_id"`
	ChargeID string `json:"charge_id"`
}

var ProcessOrder = orcher.Workflow("process_order",
	func(ctx *orcher.WorkflowContext, order Order) (Receipt, error) {
		chargeID, err := ctx.ExecuteTask(ChargeCard, order).Get()
		if err != nil {
			return Receipt{}, err
		}
		return Receipt{OrderID: order.ID, ChargeID: chargeID}, nil
	})

// [end:define]

var ChargeCard = orcher.Task("charge_card",
	func(ctx orcher.TaskContext, order Order) (string, error) { return "ch_" + order.ID, nil }).Retry(3)

var SendEmail = orcher.Task("send_email",
	func(ctx orcher.TaskContext, email string) (bool, error) { return true, nil })

// [start:no-input]
var Cleanup = orcher.Workflow("cleanup",
	func(ctx *orcher.WorkflowContext, _ struct{}) (struct{}, error) {
		return struct{}{}, ctx.Sleep(time.Hour)
	})

// [end:no-input]

// [start:options]
var ChargeSoon = orcher.Workflow("charge_soon",
	func(ctx *orcher.WorkflowContext, order Order) (string, error) {
		return ctx.ExecuteTask(ChargeCard, order).
			Timeout(30 * time.Second).
			RetryPolicy(orcher.RetryPolicy{MaxAttempts: 10, MaxInterval: 5 * time.Minute}).
			Priority(5).
			Get()
	})

// [end:options]

// [start:elsewhere]
// ScoreFraud runs on a worker written in Python.
var ScoreFraud = orcher.Task[Order, float64]("score_fraud", nil)

var CheckOrder = orcher.Workflow("check_order",
	func(ctx *orcher.WorkflowContext, order Order) (bool, error) {
		score, err := ctx.ExecuteTask(ScoreFraud, order).Get()
		return score < 0.8, err
	})

// [end:elsewhere]

// [start:parallel]
var PriceItem = orcher.Task("price_item",
	func(ctx orcher.TaskContext, item string) (int, error) { return 100 * len(item), nil })

var PriceOrder = orcher.Workflow("price_order",
	func(ctx *orcher.WorkflowContext, items []string) (int, error) {
		// Each call starts here, and none waits for another.
		var prices []*orcher.TaskCall[int]
		for _, item := range items {
			prices = append(prices, ctx.ExecuteTask(PriceItem, item))
		}
		total := 0
		for _, price := range prices {
			cents, err := price.Get()
			if err != nil {
				return 0, err
			}
			total += cents
		}
		return total, nil
	})

// [end:parallel]

// [start:go]
var ChargeAndNotify = orcher.Workflow("charge_and_notify",
	func(ctx *orcher.WorkflowContext, order Order) (string, error) {
		// Two steps that follow one another, beside the charge.
		followUp := ctx.Go(func(ctx *orcher.WorkflowContext) (bool, error) {
			if err := ctx.Sleep(10 * time.Minute); err != nil {
				return false, err
			}
			return ctx.ExecuteTask(SendEmail, order.Email).Get()
		})
		chargeID, err := ctx.ExecuteTask(ChargeCard, order).Get()
		if err != nil {
			return "", err
		}
		_, err = followUp.Get()
		return chargeID, err
	})

// [end:go]

// [start:inline]
var Onboard = orcher.Workflow("onboard",
	func(ctx *orcher.WorkflowContext, email string) (string, error) {
		return ctx.Execute("choose region", func() (string, error) {
			return lookUpRegion(email)
		})
	})

// [end:inline]

func lookUpRegion(string) (string, error) { return "eu", nil }

// [start:timers]
var Trial = orcher.Workflow("trial",
	func(ctx *orcher.WorkflowContext, email string) (bool, error) {
		if err := ctx.Sleep(14 * 24 * time.Hour); err != nil {
			return false, err
		}
		return ctx.ExecuteTask(SendEmail, email).Get()
	})

// [end:timers]

// [start:child]
var ShipOrder = orcher.Workflow("ship_order",
	func(ctx *orcher.WorkflowContext, order Order) (string, error) {
		// Start the child and wait for its result.
		receipt, err := ctx.ExecuteChildWorkflow(ProcessOrder, order).
			WorkflowID(ctx.WorkflowID() + "-payment").
			ExecutionTimeout(time.Hour).
			Get()
		if err != nil {
			return "", err
		}

		// Or start it and keep a handle, to work with it while it runs.
		trial, err := ctx.StartChildWorkflow(Trial, order.Email).
			OrphanPolicy(orcher.OrphanAbandon).
			Get()
		if err != nil {
			return "", err
		}
		return receipt.ChargeID + " " + trial.WorkflowID(), nil
	})

// [end:child]

// [start:events]
type Decision struct {
	Approved bool   `json:"approved"`
	Reviewer string `json:"reviewer"`
}

var Review = orcher.Workflow("review",
	func(ctx *orcher.WorkflowContext, documentID string) (string, error) {
		// As long as it takes.
		if _, err := ctx.WaitForEvent[string]("submitted"); err != nil {
			return "", err
		}
		// At most three days.
		decision, arrived, err := ctx.WaitForEventWithTimeout[Decision]("decision", 72*time.Hour)
		switch {
		case err != nil:
			return "", err
		case !arrived:
			return "expired", nil
		case decision.Approved:
			return "approved by " + decision.Reviewer, nil
		default:
			return "rejected by " + decision.Reviewer, nil
		}
	})

// [end:events]

// [start:failures]
var ChargeOrInvoice = orcher.Workflow("charge_or_invoice",
	func(ctx *orcher.WorkflowContext, order Order) (string, error) {
		chargeID, err := ctx.ExecuteTask(ChargeCard, order).Get()
		if failed, ok := errors.AsType[*orcher.TaskFailedError](err); ok && failed.ErrorType == "CardDeclined" {
			_, err := ctx.ExecuteTask(SendEmail, order.Email).Get()
			return "invoiced", err
		}
		if err != nil {
			return "", fmt.Errorf("charge order %s: %w", order.ID, err)
		}
		return chargeID, nil
	})

// [end:failures]

// [start:cancel]
var Reserve = orcher.Workflow("reserve",
	func(ctx *orcher.WorkflowContext, order Order) (string, error) {
		chargeID, err := ctx.ExecuteTask(ChargeCard, order).Get()
		if err != nil {
			return "", err
		}
		err = ctx.Sleep(24 * time.Hour)
		if errors.Is(err, orcher.ErrWorkflowCanceled) {
			// Every later call works as usual, so there is time to clean up.
			if _, cleanupErr := ctx.ExecuteTask(RefundCard, chargeID).Get(); cleanupErr != nil {
				return "", cleanupErr
			}
			return "", err // the workflow ends as cancelled
		}
		return chargeID, err
	})

// [end:cancel]

var RefundCard = orcher.Task("refund_card",
	func(ctx orcher.TaskContext, chargeID string) (bool, error) { return true, nil }).Retry(10)

// [start:queries]
var GetStatus = orcher.Query("get_status",
	func(ctx *orcher.WorkflowContext, _ struct{}) (string, error) {
		status, _, err := ctx.GetState[string]("status")
		return status, err
	})

var ChangeAddress = orcher.Update("change_address",
	func(ctx *orcher.WorkflowContext, address string) (bool, error) {
		if address == "" {
			return false, errors.New("an address is needed")
		}
		return true, ctx.SetState("address", address)
	})

var Deliver = orcher.Workflow("deliver",
	func(ctx *orcher.WorkflowContext, order Order) (string, error) {
		if err := ctx.SetState("status", "packing"); err != nil {
			return "", err
		}
		if _, err := ctx.WaitForEvent[bool]("packed"); err != nil {
			return "", err
		}
		if err := ctx.SetState("status", "shipped"); err != nil {
			return "", err
		}
		address, _, err := ctx.GetState[string]("address")
		return address, err
	})

// [end:queries]

// [start:handlers]
var GetRemaining = orcher.Query[struct{}, int]("get_remaining", nil)

var SendAll = orcher.Workflow("send_all",
	func(ctx *orcher.WorkflowContext, emails []string) (int, error) {
		remaining := len(emails)
		err := ctx.RegisterQueryHandler(GetRemaining, func(struct{}) (int, error) { return remaining, nil })
		if err != nil {
			return 0, err
		}
		for _, email := range emails {
			if _, err := ctx.ExecuteTask(SendEmail, email).Get(); err != nil {
				return 0, err
			}
			remaining--
		}
		return len(emails), nil
	})

// [end:handlers]

// [start:deterministic]
var Lottery = orcher.Workflow("lottery",
	func(ctx *orcher.WorkflowContext, entrants []string) (string, error) {
		if len(entrants) == 0 {
			return "", errors.New("nobody entered")
		}
		drawID := ctx.Random().UUID()
		winner := ctx.Random().Choose(entrants)
		drawnAt := ctx.Time().Now()
		return fmt.Sprintf("%s won draw %s at %s", winner, drawID, drawnAt.Format(time.RFC3339)), nil
	})

// [end:deterministic]

// [start:elapsed]
type Claim struct {
	ID    string `json:"id"`
	Email string `json:"email"`
}

// The customer has 14 days to send all three documents.
var CollectDocuments = orcher.Workflow("collect_documents",
	func(ctx *orcher.WorkflowContext, claim Claim) (string, error) {
		const deadline = 14 * 24 * time.Hour

		for received := 0; received < 3; received++ {
			left := deadline - ctx.Time().Elapsed()
			if left <= 0 {
				return "closed", nil
			}
			_, arrived, err := ctx.WaitForEventWithTimeout[string]("document", left)
			if err != nil {
				return "", err
			}
			if !arrived {
				return "closed", nil
			}
		}
		return "complete", nil
	})

// [end:elapsed]

// [start:logging]
var Logged = orcher.Workflow("logged",
	func(ctx *orcher.WorkflowContext, email string) (bool, error) {
		if !ctx.IsReplaying() {
			slog.Info("sending", "workflow", ctx.WorkflowID(), "email", email)
		}
		return ctx.ExecuteTask(SendEmail, email).Get()
	})

// [end:logging]

// [start:patched]
var Fulfil = orcher.Workflow("fulfil",
	func(ctx *orcher.WorkflowContext, order Order) (string, error) {
		if ctx.Patched("fraud-check") {
			if _, err := ctx.ExecuteTask(ScoreFraud, order).Get(); err != nil {
				return "", err
			}
		}
		return ctx.ExecuteTask(ChargeCard, order).Get()
	})

// [end:patched]

// [start:restart]
type Cursor struct {
	Position int `json:"position"`
}

var Poll = orcher.Workflow("poll",
	func(ctx *orcher.WorkflowContext, cursor Cursor) (struct{}, error) {
		for range 100 {
			next, err := ctx.ExecuteTask(ReadPage, cursor).Get()
			if err != nil {
				return struct{}{}, err
			}
			cursor = next
			if err := ctx.Sleep(time.Minute); err != nil {
				return struct{}{}, err
			}
		}
		return struct{}{}, ctx.RestartFresh(cursor)
	})

// [end:restart]

var ReadPage = orcher.Task("read_page",
	func(ctx orcher.TaskContext, cursor Cursor) (Cursor, error) { return Cursor{cursor.Position + 1}, nil })
