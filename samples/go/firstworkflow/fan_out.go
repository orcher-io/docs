package firstworkflow

import (
	"errors"
	"fmt"
	"strings"

	orcher "github.com/orcher-io/sdk-go"
)

// Many tasks at once: content/guides/patterns/fan-out-fan-in/index.mdx.

// [start:invoices]
var SendInvoice = orcher.Task("send_invoice",
	func(ctx orcher.TaskContext, customer string) (bool, error) {
		// Send the invoice here.
		if !strings.Contains(customer, "@") {
			return false, fmt.Errorf("%s is not an address", customer)
		}
		return true, nil
	}).Retry(3)

var SendInvoices = orcher.Workflow("send_invoices",
	func(ctx *orcher.WorkflowContext, customers []string) ([]string, error) {
		// Fan out: start every task.
		var calls []*orcher.TaskCall[bool]
		for _, customer := range customers {
			calls = append(calls, ctx.ExecuteTask(SendInvoice, customer))
		}

		// Fan in: wait until all have ended.
		failed := []string{}
		for i, call := range calls {
			_, err := call.Get()
			if _, ok := errors.AsType[*orcher.TaskFailedError](err); ok {
				failed = append(failed, customers[i])
			} else if err != nil {
				return nil, err
			}
		}
		return failed, nil
	})

// [end:invoices]
