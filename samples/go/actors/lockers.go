package actors

import (
	"context"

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
