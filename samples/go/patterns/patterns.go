// Package patterns is the samples for content/guides/sdk/go/patterns.mdx.
package patterns

import (
	"errors"
	"fmt"
	"net/http"
	"slices"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// [start:saga]
type Trip struct {
	Hotel  string `json:"hotel"`
	Flight string `json:"flight"`
	Card   string `json:"card"`
}

var BookTrip = orcher.Workflow("book_trip",
	func(ctx *orcher.WorkflowContext, trip Trip) (string, error) {
		var saga orcher.Saga

		_, err := saga.AddStep(ctx.ExecuteTask(BookHotel, trip.Hotel).Get).
			WithCompensation(func() (bool, error) { return ctx.ExecuteTask(CancelHotel, trip.Hotel).Get() }).
			Execute()
		if err != nil {
			return "", err
		}

		// A compensation that needs the step's result.
		flightID, err := saga.AddStep(ctx.ExecuteTask(BookFlight, trip.Flight).Get).Execute()
		if err != nil {
			return "", err // the hotel is cancelled by now
		}
		saga.AddCompensation("cancel flight", func() (bool, error) {
			return ctx.ExecuteTask(CancelFlight, flightID).Get()
		})

		chargeID, err := saga.AddStep(ctx.ExecuteTask(ChargeTrip, trip.Card).Get).Execute()
		if err != nil {
			return "", err // the flight and then the hotel are cancelled by now
		}
		saga.Commit()
		return chargeID, nil
	})

// [end:saga]

var BookHotel = orcher.Task("book_hotel",
	func(ctx orcher.TaskContext, hotel string) (string, error) { return "ht_" + hotel, nil })

var CancelHotel = orcher.Task("cancel_hotel",
	func(ctx orcher.TaskContext, hotel string) (bool, error) { return true, nil }).Retry(10)

var BookFlight = orcher.Task("book_flight",
	func(ctx orcher.TaskContext, flight string) (string, error) { return "fl_" + flight, nil })

var CancelFlight = orcher.Task("cancel_flight",
	func(ctx orcher.TaskContext, flightID string) (bool, error) { return true, nil }).Retry(10)

var ChargeTrip = orcher.Task("charge_trip",
	func(ctx orcher.TaskContext, card string) (string, error) { return "ch_" + card, nil })

// [start:parallel]
var ResizeImage = orcher.Task("resize_image",
	func(ctx orcher.TaskContext, url string) (string, error) { return url + "?w=640", nil })

var ResizeAll = orcher.Workflow("resize_all",
	func(ctx *orcher.WorkflowContext, urls []string) ([]string, error) {
		var calls []*orcher.TaskCall[string]
		for _, url := range urls {
			calls = append(calls, ctx.ExecuteTask(ResizeImage, url))
		}
		var resized []string
		for _, call := range calls {
			url, err := call.Get()
			if err != nil {
				return nil, err
			}
			resized = append(resized, url)
		}
		return resized, nil
	})

// [end:parallel]

// [start:fan-out]
var SumChunk = orcher.Workflow("sum_chunk",
	func(ctx *orcher.WorkflowContext, rows []int) (int, error) {
		total := 0
		for _, row := range rows {
			total += row
		}
		return total, nil
	})

var SumAll = orcher.Workflow("sum_all",
	func(ctx *orcher.WorkflowContext, rows []int) (int, error) {
		// Fan out: start one child per chunk without waiting.
		var children []*orcher.ChildWorkflowCall[int]
		for chunk := range slices.Chunk(rows, 1_000) {
			id := fmt.Sprintf("%s-chunk-%d", ctx.WorkflowID(), len(children))
			children = append(children, ctx.ExecuteChildWorkflow(SumChunk, chunk).WorkflowID(id))
		}
		// Fan in: wait for each result.
		total := 0
		for _, child := range children {
			partial, err := child.Get()
			if err != nil {
				return 0, err
			}
			total += partial
		}
		return total, nil
	})

// [end:fan-out]

// [start:approval]
type Decision struct {
	Approved bool   `json:"approved"`
	Reviewer string `json:"reviewer"`
}

var PublishDocument = orcher.Workflow("publish_document",
	func(ctx *orcher.WorkflowContext, documentID string) (string, error) {
		if _, err := ctx.ExecuteTask(AskForReview, documentID).Get(); err != nil {
			return "", err
		}
		decision, arrived, err := ctx.WaitForEventWithTimeout[Decision]("decision", 7*24*time.Hour)
		if err != nil {
			return "", err
		}
		if !arrived {
			return "expired", nil
		}
		if !decision.Approved {
			return "rejected by " + decision.Reviewer, nil
		}
		return "published", nil
	})

// [end:approval]

var AskForReview = orcher.Task("ask_for_review",
	func(ctx orcher.TaskContext, documentID string) (bool, error) { return true, nil })

// [start:partial-failures]
type Report struct {
	Resized []string `json:"resized"`
	Failed  []string `json:"failed"`
}

var ResizeWhatWorks = orcher.Workflow("resize_what_works",
	func(ctx *orcher.WorkflowContext, urls []string) (Report, error) {
		var calls []*orcher.TaskCall[string]
		for _, url := range urls {
			calls = append(calls, ctx.ExecuteTask(ResizeImage, url))
		}
		var report Report
		for i, call := range calls {
			resized, err := call.Get()
			if _, failed := errors.AsType[*orcher.TaskFailedError](err); failed {
				report.Failed = append(report.Failed, urls[i])
				continue
			}
			if err != nil {
				return Report{}, err // such as the workflow being cancelled
			}
			report.Resized = append(report.Resized, resized)
		}
		return report, nil
	})

// [end:partial-failures]

// [start:state-machine]
var Subscription = orcher.Workflow("subscription",
	func(ctx *orcher.WorkflowContext, customerID string) (string, error) {
		state := "trial"
		for state != "ended" {
			if err := ctx.SetState("state", state); err != nil {
				return "", err
			}
			switch state {
			case "trial":
				paid, arrived, err := ctx.WaitForEventWithTimeout[bool]("paid", 14*24*time.Hour)
				if err != nil {
					return "", err
				}
				state = "ended"
				if arrived && paid {
					state = "active"
				}
			case "active":
				if _, err := ctx.WaitForEvent[bool]("cancelled"); err != nil {
					return "", err
				}
				state = "ended"
			}
		}
		return state, nil
	})

// [end:state-machine]

// [start:shared-client]
type Catalog struct {
	HTTP *http.Client
}

func (c *Catalog) Fetch(ctx orcher.TaskContext, url string) (int, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return 0, err
	}
	response, err := c.HTTP.Do(request)
	if err != nil {
		return 0, err
	}
	defer response.Body.Close()
	return response.StatusCode, nil
}

var FetchProduct = orcher.TaskMethod("fetch_product", (*Catalog).Fetch)

func shareClient(worker *orcher.Worker) error {
	return worker.RegisterTaskInstance(&Catalog{HTTP: &http.Client{Timeout: 10 * time.Second}})
}

// [end:shared-client]

// [start:by-reference]
var ExtractRows = orcher.Task("extract_rows",
	func(ctx orcher.TaskContext, source string) (string, error) {
		// Write the rows to object storage, and return where they are.
		return "s3://exports/" + ctx.RunID() + ".parquet", nil
	})

var LoadRows = orcher.Task("load_rows",
	func(ctx orcher.TaskContext, location string) (int, error) {
		// Read the rows from location.
		return 1_000_000, nil
	})

var CopyTable = orcher.Workflow("copy_table",
	func(ctx *orcher.WorkflowContext, source string) (int, error) {
		location, err := ctx.ExecuteTask(ExtractRows, source).Get()
		if err != nil {
			return 0, err
		}
		return ctx.ExecuteTask(LoadRows, location).Get()
	})

// [end:by-reference]
