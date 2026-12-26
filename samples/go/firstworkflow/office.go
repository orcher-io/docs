package firstworkflow

import (
	"fmt"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// One order, four teams: content/guides/use-cases/distributed-systems/index.mdx.

var UpdateSystem = orcher.Task("update_system",
	func(ctx orcher.TaskContext, text string) (bool, error) {
		// Call the team's own system here. A real team has a task for each call.
		fmt.Println(text)
		return true, nil
	}).Retry(10)

// [start:connect]
var ConnectOffice = orcher.Workflow("connect_office",
	func(ctx *orcher.WorkflowContext, office string) (string, error) {
		// 1. The network team reserves a line to the building.
		line, err := ctx.ExecuteChildWorkflow(ReserveLine, office).TaskQueue("network").Get()
		if err != nil {
			return "", err
		}

		// 2. The warehouse and the technicians work at the same time, for days.
		router := ctx.ExecuteChildWorkflow(ShipRouter, office).TaskQueue("warehouse")
		visit := ctx.ExecuteChildWorkflow(SendTechnician, office).
			WorkflowID(office + "-visit").
			TaskQueue("technicians")
		if _, err := router.Get(); err != nil {
			return "", err
		}
		answer, err := visit.Get()
		if err != nil {
			return "", err
		}

		// 3. The line can't be built: give back what the teams did so far.
		if answer == "impossible" {
			_, err := ctx.ExecuteChildWorkflow(TakeBackRouter, office).TaskQueue("warehouse").Get()
			if err != nil {
				return "", err
			}
			_, err = ctx.ExecuteChildWorkflow(ReleaseLine, line).TaskQueue("network").Get()
			return "cancelled", err
		}

		// 4. The office is online, so the customer starts to pay.
		_, err = ctx.ExecuteChildWorkflow(StartBilling, office).TaskQueue("billing").Get()
		return "online", err
	})

// [end:connect]

// [start:visit]
var SendTechnician = orcher.Workflow("send_technician",
	func(ctx *orcher.WorkflowContext, office string) (string, error) {
		for {
			_, err := ctx.ExecuteTask(UpdateSystem, office+": book a technician").Get()
			if err != nil {
				return "", err
			}

			// The technician's app sends "online" or "impossible" after the visit.
			// If nobody went there for a week, book again.
			answer, arrived, err := ctx.WaitForEventWithTimeout[string]("visited", 7*24*time.Hour)
			if arrived || err != nil {
				return answer, err
			}
		}
	})

// [end:visit]

var ReserveLine = orcher.Workflow("reserve_line",
	func(ctx *orcher.WorkflowContext, office string) (string, error) {
		line := "line-" + office
		_, err := ctx.ExecuteTask(UpdateSystem, line+": reserved").Get()
		return line, err
	})

var ReleaseLine = orcher.Workflow("release_line",
	func(ctx *orcher.WorkflowContext, line string) (bool, error) {
		return ctx.ExecuteTask(UpdateSystem, line+": released").Get()
	})

var ShipRouter = orcher.Workflow("ship_router",
	func(ctx *orcher.WorkflowContext, office string) (bool, error) {
		return ctx.ExecuteTask(UpdateSystem, office+": router sent").Get()
	})

var TakeBackRouter = orcher.Workflow("take_back_router",
	func(ctx *orcher.WorkflowContext, office string) (bool, error) {
		return ctx.ExecuteTask(UpdateSystem, office+": router picked up").Get()
	})

var StartBilling = orcher.Workflow("start_billing",
	func(ctx *orcher.WorkflowContext, office string) (bool, error) {
		return ctx.ExecuteTask(UpdateSystem, office+": billing started").Get()
	})
