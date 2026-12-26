package firstworkflow

import (
	"errors"
	"fmt"
	"strings"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// A customer imports a file: content/guides/learning/data-engineers/etl-pipelines.mdx.

const batchSize = 5_000

type FileCheck struct {
	Rows int `json:"rows"`
	Bad  int `json:"bad"`
}

var CheckFile = orcher.Task("check_file",
	func(ctx orcher.TaskContext, file string) (FileCheck, error) {
		// Read the whole file once. Write the rows that can't be imported to a
		// second file, with the reason for each, so that the customer can see them.
		if strings.HasPrefix(file, "clean") {
			return FileCheck{Rows: 23_000}, nil
		}
		return FileCheck{Rows: 23_000, Bad: 12}, nil
	}).Retry(3).Timeout(10 * time.Minute)

// [start:batch]
type RowBatch struct {
	File  string `json:"file"`
	First int    `json:"first"`
}

var SaveRows = orcher.Task("save_rows",
	func(ctx orcher.TaskContext, batch RowBatch) (bool, error) {
		if strings.Contains(batch.File, "broken") && batch.First == 10_000 {
			return false, errors.New("the database refuses these rows")
		}
		// In one database transaction:
		// 1. Read the next 5,000 rows of the file, starting at this one.
		// 2. Save the good ones, each with the name of the file and its row number.
		//    Skip a row that is already there (ON CONFLICT DO NOTHING).
		fmt.Printf("%s: saved from row %d\n", batch.File, batch.First)
		return true, nil
	}).Retry(5)

// [end:batch]

var RemoveRows = orcher.Task("remove_rows",
	func(ctx orcher.TaskContext, file string) (bool, error) {
		// Delete every row that was saved with the name of this file.
		fmt.Printf("%s: removed all rows\n", file)
		return true, nil
	}).Retry(10)

var SendMail = orcher.Task("send_mail",
	func(ctx orcher.TaskContext, text string) (bool, error) {
		fmt.Println(text)
		return true, nil
	}).Retry(5)

// [start:import]
var ImportFile = orcher.Workflow("import_file",
	func(ctx *orcher.WorkflowContext, file string) (string, error) {
		// 1. Check all rows before the first one is saved.
		check, err := ctx.ExecuteTask(CheckFile, file).Get()
		if err != nil {
			return "", err
		}
		done, total := 0, check.Rows
		err = ctx.RegisterQueryHandler(GetProgress, func(struct{}) (Progress, error) {
			return Progress{Done: done, Total: total}, nil
		})
		if err != nil {
			return "", err
		}

		// 2. Some rows are bad. Let the customer decide, for up to a week.
		if check.Bad > 0 {
			text := fmt.Sprintf("%s: %d rows can't be imported. Go on without them?", file, check.Bad)
			if _, err := ctx.ExecuteTask(SendMail, text).Get(); err != nil {
				return "", err
			}
			answer, _, err := ctx.WaitForEventWithTimeout[string]("answer", 7*24*time.Hour)
			if err != nil {
				return "", err
			}
			if answer != "go on" {
				return "stopped", nil
			}
		}

		// 3. Save the rows, one batch after the other.
		for done < total {
			_, err := ctx.ExecuteTask(SaveRows, RowBatch{file, done}).Get()
			if _, failed := errors.AsType[*orcher.TaskFailedError](err); failed {
				// Half an import helps nobody, so take back the other batches.
				if _, err := ctx.ExecuteTask(RemoveRows, file).Get(); err != nil {
					return "", err
				}
				_, err := ctx.ExecuteTask(SendMail, file+": nothing was imported").Get()
				return "failed", err
			} else if err != nil {
				return "", err
			}
			done = min(done+batchSize, total)
		}

		// 4. It was the wrong file? The customer has a day to undo it.
		_, err = ctx.ExecuteTask(SendMail, file+": done. You can undo it for a day.").Get()
		if err != nil {
			return "", err
		}
		_, undo, err := ctx.WaitForEventWithTimeout[bool]("undo", 24*time.Hour)
		if err != nil {
			return "", err
		}
		if !undo {
			return "imported", nil
		}
		_, err = ctx.ExecuteTask(RemoveRows, file).Get()
		return "undone", err
	})

// [end:import]
