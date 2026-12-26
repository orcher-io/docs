package firstworkflow

import (
	"errors"
	"fmt"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// Loading data every night: content/guides/use-cases/data-processing/index.mdx.

type Night struct {
	Day   string   `json:"day"`
	Shops []string `json:"shops"`
}

type ShopFile struct {
	Day  string `json:"day"`
	Shop string `json:"shop"`
}

var ListShops = orcher.Task("list_shops",
	func(ctx orcher.TaskContext, day string) (Night, error) {
		// The schedule always says "yesterday". Look up which date that is, and
		// read from your database which shops were open.
		if day == "yesterday" {
			day = "2026-12-25"
		}
		return Night{day, []string{"oslo", "bergen", "paris", "lagos"}}, nil
	}).Retry(10)

// [start:load]
var LoadShop = orcher.Task("load_shop",
	func(ctx orcher.TaskContext, file ShopFile) (bool, error) {
		if file.Shop == "lagos" {
			return false, errors.New("the file has no prices")
		}
		// In one database transaction:
		// 1. Delete the rows of this shop and day from the draft table.
		// 2. Copy the rows of the file into the draft table.
		// 3. Put rows that make no sense, such as a price below zero, into a
		//    table of their own, so that someone can look at them.
		fmt.Printf("%s %s: loaded\n", file.Day, file.Shop)
		return true, nil
	}).Retry(5)

// [end:load]

var TellDataTeam = orcher.Task("tell_data_team",
	func(ctx orcher.TaskContext, text string) (bool, error) {
		// Send a message to the people who can repair a file.
		fmt.Println(text)
		return true, nil
	}).Retry(10)

var PublishDay = orcher.Task("publish_day",
	func(ctx orcher.TaskContext, day string) (bool, error) {
		// Copy the day from the draft table to the table that the buyers see.
		// Replace what is there for this day, in one database transaction.
		fmt.Printf("%s: published\n", day)
		return true, nil
	}).Retry(10)

var TellBuyers = orcher.Task("tell_buyers",
	func(ctx orcher.TaskContext, text string) (bool, error) {
		// Send an email to the buyers.
		fmt.Println(text)
		return true, nil
	}).Retry(10)

// [start:nightly]
var NightlySales = orcher.Workflow("nightly_sales",
	func(ctx *orcher.WorkflowContext, day string) ([]string, error) {
		night, err := ctx.ExecuteTask(ListShops, day).Get()
		if err != nil {
			return nil, err
		}
		day = night.Day

		// 1. Load the files of all shops at the same time.
		missing, err := loadShops(ctx, day, night.Shops)
		if err != nil {
			return nil, err
		}

		// 2. Some files are broken. Give the data team two hours to repair them,
		//    and then load only those again.
		if len(missing) > 0 {
			text := fmt.Sprintf("%s: please repair the files of %v", day, missing)
			if _, err := ctx.ExecuteTask(TellDataTeam, text).Get(); err != nil {
				return nil, err
			}
			_, _, err := ctx.WaitForEventWithTimeout[string]("repaired", 2*time.Hour)
			if err != nil {
				return nil, err
			}
			if missing, err = loadShops(ctx, day, missing); err != nil {
				return nil, err
			}
		}

		// 3. Only now do the buyers see the new day, all shops at once.
		if _, err := ctx.ExecuteTask(PublishDay, day).Get(); err != nil {
			return nil, err
		}
		text := fmt.Sprintf("%s: the sales are ready, missing shops: %v", day, missing)
		_, err = ctx.ExecuteTask(TellBuyers, text).Get()
		return missing, err
	})

// loadShops loads the files of these shops, and returns the shops that failed.
func loadShops(ctx *orcher.WorkflowContext, day string, shops []string) ([]string, error) {
	var loading []*orcher.TaskCall[bool]
	for _, shop := range shops {
		loading = append(loading, ctx.ExecuteTask(LoadShop, ShopFile{day, shop}))
	}

	failed := []string{}
	for i, call := range loading {
		_, err := call.Get()
		if _, ok := errors.AsType[*orcher.TaskFailedError](err); ok {
			failed = append(failed, shops[i])
		} else if err != nil {
			return nil, err
		}
	}
	return failed, nil
}

// [end:nightly]

// [start:sync]
var CopyChanges = orcher.Task("copy_changes",
	func(ctx orcher.TaskContext, position int) (int, error) {
		// Read the price changes after this position from the main database, and
		// save them in the shops' database. Return the position of the last one,
		// or the same position if nothing has changed.
		fmt.Printf("prices: copied the changes after %d\n", position)
		return position + 1, nil
	}).Retry(10)

var SyncPrices = orcher.Workflow("sync_prices",
	func(ctx *orcher.WorkflowContext, position int) (bool, error) {
		for range 288 {
			next, err := ctx.ExecuteTask(CopyChanges, position).Get()
			if err != nil {
				return false, err
			}
			position = next
			if err := ctx.Sleep(5 * time.Minute); err != nil {
				return false, err
			}
		}

		// After a day, go on in a new run with an empty journal.
		return true, ctx.RestartFresh(position)
	})

// [end:sync]

// [start:move]
var CopyBatch = orcher.Task("copy_batch",
	func(ctx orcher.TaskContext, lastID int) (int, error) {
		// Copy the next 10,000 rows with an ID above this one, in the order of
		// their IDs. Leave out rows that are already there. Return the last ID,
		// or the same ID if no rows are left.
		fmt.Printf("old sales: copied the rows after %d\n", lastID)
		return min(lastID+10_000, 35_000), nil
	}).Retry(10)

var MoveOldSales = orcher.Workflow("move_old_sales",
	func(ctx *orcher.WorkflowContext, lastID int) (int, error) {
		for range 1000 {
			next, err := ctx.ExecuteTask(CopyBatch, lastID).Get()
			if err != nil || next == lastID {
				return lastID, err
			}
			lastID = next
		}

		// After 1,000 batches, go on in a new run with an empty journal.
		return lastID, ctx.RestartFresh(lastID)
	})

// [end:move]
