package firstworkflow

import (
	"errors"
	"fmt"

	orcher "github.com/orcher-io/sdk-go"
)

// Shown in content/guides/patterns/saga/index.mdx.

// [start:saga]
var BookHotel = orcher.Task("book_hotel",
	func(ctx orcher.TaskContext, tripID string) (string, error) {
		// Book the hotel here, and give the hotel your trip ID.
		return "hotel for " + tripID, nil
	}).Retry(3)

var CancelHotel = orcher.Task("cancel_hotel",
	func(ctx orcher.TaskContext, tripID string) (bool, error) {
		// Cancel by trip ID. If there is no such booking, that's fine.
		fmt.Println("hotel cancelled for", tripID)
		return true, nil
	}).Retry(20)

var BookFlight = orcher.Task("book_flight",
	func(ctx orcher.TaskContext, tripID string) (string, error) {
		// Book the flight here.
		if tripID == "full" {
			return "", errors.New("no seats left")
		}
		return "flight for " + tripID, nil
	}).Retry(3)

var CancelFlight = orcher.Task("cancel_flight",
	func(ctx orcher.TaskContext, tripID string) (bool, error) {
		fmt.Println("flight cancelled for", tripID)
		return true, nil
	}).Retry(20)

var BookTrip = orcher.Workflow("book_trip",
	func(ctx *orcher.WorkflowContext, tripID string) ([]string, error) {
		var saga orcher.Saga

		// First say how to undo the step, then do it.
		saga.AddCompensation("cancel hotel", func() (bool, error) {
			return ctx.ExecuteTask(CancelHotel, tripID).Get()
		})
		hotel, err := saga.AddStep(ctx.ExecuteTask(BookHotel, tripID).Get).Execute()
		if err != nil {
			return nil, err
		}

		saga.AddCompensation("cancel flight", func() (bool, error) {
			return ctx.ExecuteTask(CancelFlight, tripID).Get()
		})
		flight, err := saga.AddStep(ctx.ExecuteTask(BookFlight, tripID).Get).Execute()
		if err != nil {
			return nil, err // the flight and then the hotel are cancelled by now
		}

		saga.Commit()
		return []string{hotel, flight}, nil
	})

// [end:saga]
