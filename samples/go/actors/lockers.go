package actors

import (
	"context"
	"fmt"

	orcher "github.com/orcher-io/sdk-go"
)

// [start:lockers]
const doorCount = 40

// Which door each parcel has.
type doorsByParcel map[string]int

func readDoors(ctx orcher.ActorContext) (doorsByParcel, error) {
	doors, found, err := ctx.State().Get[doorsByParcel]("doors")
	if !found {
		doors = doorsByParcel{}
	}
	return doors, err
}

var LockerStation = orcher.Actor("LockerStation")

// Assign gives the parcel a free door. 0 means that the station is full.
var Assign = LockerStation.Operation("assign",
	func(ctx orcher.ActorContext, parcel string) (int, error) {
		doors, err := readDoors(ctx)
		if err != nil {
			return 0, err
		}
		if door, ok := doors[parcel]; ok {
			return door, nil // The courier's phone asked twice
		}
		taken := map[int]bool{}
		for _, door := range doors {
			taken[door] = true
		}
		for door := 1; door <= doorCount; door++ {
			if !taken[door] {
				doors[parcel] = door
				return door, ctx.State().Set("doors", doors)
			}
		}
		return 0, nil
	})

var Collect = LockerStation.Operation("collect",
	func(ctx orcher.ActorContext, parcel string) (bool, error) {
		doors, err := readDoors(ctx)
		if err != nil {
			return false, err
		}
		if _, ok := doors[parcel]; !ok {
			return false, nil
		}
		delete(doors, parcel)
		return true, ctx.State().Set("doors", doors)
	})

var Free = LockerStation.SharedOperation("free",
	func(ctx orcher.SharedActorContext, _ struct{}) (int, error) {
		doors, _, err := ctx.State().Get[doorsByParcel]("doors")
		return doorCount - len(doors), err
	})

// [end:lockers]

// [start:lockers-call]
func deliver(ctx context.Context, client *orcher.Client, parcel string) (int, error) {
	return client.Actor(LockerStation, "oslo-central-17").Invoke(ctx, Assign, parcel)
}

// [end:lockers-call]

// [start:lockers-state]
type Fault struct {
	Door    int    `json:"door"`
	Problem string `json:"problem"`
}

var LockerRepairs = orcher.Actor("LockerRepairs")

var Report = LockerRepairs.Operation("report",
	func(ctx orcher.ActorContext, fault Fault) (struct{}, error) {
		key := fmt.Sprintf("door:%d", fault.Door)
		return struct{}{}, ctx.State().Set(key, fault.Problem)
	})

// Repaired returns false if there was no report.
var Repaired = LockerRepairs.Operation("repaired",
	func(ctx orcher.ActorContext, door int) (bool, error) {
		return ctx.State().Delete(fmt.Sprintf("door:%d", door))
	})

var OpenRepairs = LockerRepairs.SharedOperation("open",
	func(ctx orcher.SharedActorContext, _ struct{}) ([]string, error) {
		return ctx.State().List("door:")
	})

// [end:lockers-state]

// [start:lockers-workflow]
type Stations struct {
	Client *orcher.Client
}

func (s *Stations) assignDoor(ctx orcher.TaskContext, parcel string) (int, error) {
	return s.Client.Actor(LockerStation, "oslo-central-17").Invoke(ctx, Assign, parcel)
}

var AssignDoor = orcher.TaskMethod("assign_door", (*Stations).assignDoor)

var DeliverParcel = orcher.Workflow("deliver_parcel",
	func(ctx *orcher.WorkflowContext, parcel string) (string, error) {
		door, err := ctx.ExecuteTask(AssignDoor, parcel).Get()
		if err != nil {
			return "", err
		}
		if door == 0 {
			return "take it to another station", nil
		}
		return fmt.Sprintf("door %d", door), nil
	})

// [end:lockers-workflow]
