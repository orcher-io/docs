// Package tasks is the samples for content/guides/sdk/go/tasks.mdx.
package tasks

import (
	"bytes"
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// [start:define]
type Charge struct {
	OrderID     string `json:"order_id"`
	AmountCents int    `json:"amount_cents"`
}

var ChargeCard = orcher.Task("charge_card",
	func(ctx orcher.TaskContext, charge Charge) (string, error) {
		// Call your payment provider here. ctx is an ordinary
		// context.Context, so pass it on.
		return "ch_" + charge.OrderID, nil
	}).Retry(5).Timeout(30 * time.Second)

// [end:define]

// [start:call]
var Checkout = orcher.Workflow("checkout",
	func(ctx *orcher.WorkflowContext, charge Charge) (string, error) {
		return ctx.ExecuteTask(ChargeCard, charge).Timeout(time.Minute).Get()
	})

// [end:call]

// [start:retry-policy]
var CaptureCard = orcher.Task("capture_card",
	func(ctx orcher.TaskContext, charge Charge) (string, error) {
		switch {
		case charge.AmountCents <= 0:
			// Never retried.
			return "", orcher.NewNonRetryableError("InvalidAmount", "the amount must be above zero")
		case charge.AmountCents > 100_000:
			// Not retried either: the policy below lists its type.
			return "", orcher.NewApplicationError("CardDeclined", "over the card's limit")
		}
		return "ch_" + charge.OrderID, nil
	}).RetryPolicy(orcher.RetryPolicy{
	MaxAttempts:            10,
	InitialInterval:        2 * time.Second,
	MaxInterval:            2 * time.Minute,
	BackoffCoefficient:     2,
	NonRetryableErrorTypes: []string{"CardDeclined"},
})

// [end:retry-policy]

// [start:rate-limited]
var Summarize = orcher.Task("summarize",
	func(ctx orcher.TaskContext, url string) (int, error) {
		request, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
		if err != nil {
			return 0, err
		}
		response, err := http.DefaultClient.Do(request)
		if err != nil {
			return 0, err
		}
		defer response.Body.Close()
		if response.StatusCode == http.StatusTooManyRequests {
			seconds, err := strconv.Atoi(response.Header.Get("Retry-After"))
			if err != nil {
				seconds = 30
			}
			return 0, orcher.NewRateLimitedError(time.Duration(seconds)*time.Second, "the provider is busy")
		}
		return response.StatusCode, nil
	})

// [end:rate-limited]

// [start:method]
type Accounts struct {
	DB *sql.DB
}

func (a *Accounts) Close(ctx orcher.TaskContext, accountID string) (bool, error) {
	_, err := a.DB.ExecContext(ctx, "UPDATE accounts SET closed = true WHERE id = $1", accountID)
	return err == nil, err
}

var CloseAccount = orcher.TaskMethod("close_account", (*Accounts).Close)

// [end:method]

// [start:instance]
func runWorker(ctx context.Context, db *sql.DB) error {
	worker, err := orcher.NewWorkerBuilder().TaskQueue("accounts").Build(ctx)
	if err != nil {
		return err
	}
	if err := worker.RegisterTaskInstance(&Accounts{DB: db}); err != nil {
		return err
	}
	return worker.Run(ctx)
}

// [end:instance]

// [start:heartbeat]
type Progress struct {
	Done  int `json:"done"`
	Total int `json:"total"`
}

var ImportRows = orcher.Task("import_rows",
	func(ctx orcher.TaskContext, rows []string) (int, error) {
		for i, row := range rows {
			if err := importRow(ctx, row); err != nil {
				return i, err
			}
			if err := ctx.HeartbeatWithDetails(Progress{Done: i + 1, Total: len(rows)}); err != nil {
				return i, err // the task should stop
			}
		}
		return len(rows), nil
	}).Timeout(time.Hour)

// [end:heartbeat]

func importRow(context.Context, string) error { return nil }

// [start:cancel]
var Export = orcher.Task("export",
	func(ctx orcher.TaskContext, url string) (string, error) {
		request, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
		if err != nil {
			return "", err
		}
		response, err := http.DefaultClient.Do(request)
		if errors.Is(context.Cause(ctx), orcher.ErrTaskCanceled) {
			// The engine asked the task to stop. Clean up here.
			return "", orcher.ErrTaskCanceled
		}
		if err != nil {
			return "", err
		}
		defer response.Body.Close()
		return response.Status, nil
	}).Timeout(10 * time.Minute)

// [end:cancel]

// [start:idempotency]
var Pay = orcher.Task("pay",
	func(ctx orcher.TaskContext, charge Charge) (string, error) {
		// The same on every attempt of this task, and no other's.
		key := ctx.RunID() + "/" + ctx.TaskID()

		body := fmt.Appendf(nil, `{"amount":%d}`, charge.AmountCents)
		request, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://payments.example.com/charges", bytes.NewReader(body))
		if err != nil {
			return "", err
		}
		request.Header.Set("Idempotency-Key", key)
		response, err := http.DefaultClient.Do(request)
		if err != nil {
			return "", err
		}
		defer response.Body.Close()
		return response.Status, nil
	})

// [end:idempotency]

// [start:stream]
var Answer = orcher.Task("answer",
	func(ctx orcher.TaskContext, prompt string) (string, error) {
		answer := ""
		for token := range generate(prompt) {
			if _, err := ctx.Stream("tokens").Write(token); err != nil {
				return "", err
			}
			answer += token
		}
		ctx.RecordUsage(120, 40).FinishReason("stop").Cost(0.0041, "USD")
		return answer, nil
	})

// [end:stream]

// generate stands for a call to a model.
func generate(prompt string) func(yield func(string) bool) {
	return func(yield func(string) bool) {
		for _, token := range []string{"You", " asked: ", prompt} {
			if !yield(token) {
				return
			}
		}
	}
}
