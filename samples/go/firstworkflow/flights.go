package firstworkflow

import (
	"errors"
	"fmt"
	"strings"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// A storm closes an airport: content/guides/patterns/parent-child/index.mdx.

var ListBookings = orcher.Task("list_bookings",
	func(ctx orcher.TaskContext, flight string) ([]string, error) {
		// Read them from your booking system.
		return []string{flight + "-maria", flight + "-daniel", flight + "-sofia", flight + "-no-phone"}, nil
	}).Retry(10)

var FindPlane = orcher.Task("find_plane",
	func(ctx orcher.TaskContext, flight string) (string, error) {
		// Ask the planning system for a plane with enough seats.
		return flight + "B tomorrow at 08:00", nil
	}).Retry(10)

type Text struct {
	Booking string `json:"booking"`
	Text    string `json:"text"`
}

var SendText = orcher.Task("send_text",
	func(ctx orcher.TaskContext, message Text) (bool, error) {
		if strings.HasSuffix(message.Booking, "no-phone") {
			return false, errors.New("this booking has no phone number")
		}
		fmt.Printf("%s: %s\n", message.Booking, message.Text)
		return true, nil
	}).Retry(3)

type Seat struct {
	Booking string `json:"booking"`
	Flight  string `json:"flight"`
}

var BookSeat = orcher.Task("book_seat",
	func(ctx orcher.TaskContext, seat Seat) (bool, error) {
		fmt.Printf("%s: has a seat on %s\n", seat.Booking, seat.Flight)
		return true, nil
	}).Retry(10)

var PayBack = orcher.Task("pay_back",
	func(ctx orcher.TaskContext, booking string) (bool, error) {
		// Send the booking along, so that the bank pays only once.
		fmt.Printf("%s: has the money back\n", booking)
		return true, nil
	}).Retry(10)

// [start:passenger]
var HelpPassenger = orcher.Workflow("help_passenger",
	func(ctx *orcher.WorkflowContext, booking string) (string, error) {
		text := "Your flight is cancelled. We are looking for another one."
		if _, err := ctx.ExecuteTask(SendText, Text{booking, text}).Get(); err != nil {
			return "", err
		}

		// The parent sends this event as soon as it has found another plane.
		flight, err := ctx.WaitForEvent[string]("new_flight")
		if err != nil {
			return "", err
		}
		text = "You can take " + flight + ". Is that fine, or do you want your money back?"
		if _, err := ctx.ExecuteTask(SendText, Text{booking, text}).Get(); err != nil {
			return "", err
		}

		// The answer comes from the airline's app. No answer means yes.
		answer, _, err := ctx.WaitForEventWithTimeout[string]("answer", 3*time.Hour)
		if err != nil {
			return "", err
		}

		if answer == "refund" {
			_, err := ctx.ExecuteTask(PayBack, booking).Get()
			return "refunded", err
		}
		_, err = ctx.ExecuteTask(BookSeat, Seat{booking, flight}).Get()
		return "flying", err
	})

// [end:passenger]

// [start:flight]
type Report struct {
	Flying   int `json:"flying"`
	Refunded int `json:"refunded"`
	// Bookings and flights that a person has to look at.
	Help []string `json:"help"`
}

var CancelFlight = orcher.Workflow("cancel_flight",
	func(ctx *orcher.WorkflowContext, flight string) (Report, error) {
		var report Report

		// 1. Start a child for each booking. This doesn't wait for them to finish.
		bookings, err := ctx.ExecuteTask(ListBookings, flight).Get()
		if err != nil {
			return report, err
		}
		var children []*orcher.ChildWorkflowHandle[string]
		for _, booking := range bookings {
			child, err := ctx.StartChildWorkflow(HelpPassenger, booking).WorkflowID(booking).Get()
			if err != nil {
				return report, err
			}
			children = append(children, child)
		}

		// 2. Find another plane, and tell all the children about it.
		newFlight, err := ctx.ExecuteTask(FindPlane, flight).Get()
		if err != nil {
			return report, err
		}
		for _, child := range children {
			if err := child.SendEvent("new_flight", newFlight); err != nil {
				return report, err
			}
		}

		// 3. Wait for each child. One that failed doesn't stop the others.
		for i, child := range children {
			result, err := child.Result()
			if _, ok := errors.AsType[*orcher.ChildWorkflowFailedError](err); ok {
				report.Help = append(report.Help, bookings[i])
			} else if err != nil {
				return report, err
			} else if result == "flying" {
				report.Flying++
			} else {
				report.Refunded++
			}
		}
		return report, nil
	})

// [end:flight]

// [start:airport]
var CloseAirport = orcher.Workflow("close_airport",
	func(ctx *orcher.WorkflowContext, flights []string) (Report, error) {
		var total Report

		// Start a child for each flight. Each of them starts its own children.
		var children []*orcher.ChildWorkflowCall[Report]
		for _, flight := range flights {
			child := ctx.ExecuteChildWorkflow(CancelFlight, flight).WorkflowID("cancel-" + flight)
			children = append(children, child)
		}

		// Add up the reports of all the flights.
		for i, child := range children {
			report, err := child.Get()
			if _, ok := errors.AsType[*orcher.ChildWorkflowFailedError](err); ok {
				total.Help = append(total.Help, flights[i])
				continue
			} else if err != nil {
				return total, err
			}
			total.Flying += report.Flying
			total.Refunded += report.Refunded
			total.Help = append(total.Help, report.Help...)
		}
		return total, nil
	})

// [end:airport]
