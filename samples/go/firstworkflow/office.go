package firstworkflow

import (
	"errors"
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

// [start:release]
type Install struct {
	Region  string `json:"region"`
	Version string `json:"version"`
}

var InstallVersion = orcher.Task("install_version",
	func(ctx orcher.TaskContext, install Install) (bool, error) {
		// Install the version in this region, and check that it answers.
		if install.Version == "broken" && install.Region == "asia" {
			return false, errors.New("no answer")
		}
		fmt.Printf("%s: installed %s\n", install.Region, install.Version)
		return true, nil
	}).Retry(3)

var RestoreVersion = orcher.Task("restore_version",
	func(ctx orcher.TaskContext, region string) (bool, error) {
		// Bring back the version that ran in this region before.
		fmt.Printf("%s: back on the old version\n", region)
		return true, nil
	}).Retry(10)

var ReleaseVersion = orcher.Workflow("release_version",
	func(ctx *orcher.WorkflowContext, version string) (string, error) {
		regions := []string{"europe", "america", "asia"}

		// 1. Install the version in all regions at the same time.
		var installing []*orcher.TaskCall[bool]
		for _, region := range regions {
			installing = append(installing, ctx.ExecuteTask(InstallVersion, Install{region, version}))
		}
		failed := false
		for _, call := range installing {
			_, err := call.Get()
			if _, ok := errors.AsType[*orcher.TaskFailedError](err); ok {
				failed = true
			} else if err != nil {
				return "", err
			}
		}
		if !failed {
			return "released", nil
		}

		// 2. One region failed, so all of them go back to the old version.
		var restoring []*orcher.TaskCall[bool]
		for _, region := range regions {
			restoring = append(restoring, ctx.ExecuteTask(RestoreVersion, region))
		}
		for _, call := range restoring {
			if _, err := call.Get(); err != nil {
				return "", err
			}
		}
		return "undone", nil
	})

// [end:release]
