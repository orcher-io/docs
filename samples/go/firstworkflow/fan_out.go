package firstworkflow

import (
	"errors"
	"fmt"
	"strings"

	orcher "github.com/orcher-io/sdk-go"
)

// Many tasks at once: content/guides/patterns/fan-out-fan-in/index.mdx.

type Account struct {
	Customer string `json:"customer"`
	Month    string `json:"month"`
}

var ListCustomers = orcher.Task("list_customers",
	func(ctx orcher.TaskContext, month string) ([]string, error) {
		// Read the IDs of the customers to bill from your database.
		return []string{"maria", "daniel", "sofia", "kim", "no-money"}, nil
	}).Retry(10)

var CreateInvoice = orcher.Task("create_invoice",
	func(ctx orcher.TaskContext, account Account) (string, error) {
		// Add up what the customer used, and save the invoice under this ID.
		// A second try finds the invoice and leaves it as it is.
		return account.Month + "-" + account.Customer, nil
	}).Retry(10)

var PayInvoice = orcher.Task("pay_invoice",
	func(ctx orcher.TaskContext, invoiceID string) (bool, error) {
		// Charge the card. Send the invoice ID along, so that nobody pays twice.
		if strings.HasSuffix(invoiceID, "no-money") {
			return false, errors.New("card declined")
		}
		fmt.Println(invoiceID, "paid")
		return true, nil
	}).Retry(5)

var TellFinance = orcher.Task("tell_finance",
	func(ctx orcher.TaskContext, text string) (bool, error) {
		// Send an email to the finance team.
		fmt.Println(text)
		return true, nil
	}).Retry(10)

// [start:billing]
var MonthEndBilling = orcher.Workflow("month_end_billing",
	func(ctx *orcher.WorkflowContext, month string) ([]string, error) {
		customers, err := ctx.ExecuteTask(ListCustomers, month).Get()
		if err != nil {
			return nil, err
		}

		// 1. Fan out: make every invoice at once. Fan in: wait for all of them.
		var creating []*orcher.TaskCall[string]
		for _, customer := range customers {
			creating = append(creating, ctx.ExecuteTask(CreateInvoice, Account{customer, month}))
		}
		var invoices []string
		for _, call := range creating {
			invoice, err := call.Get()
			if err != nil {
				return nil, err
			}
			invoices = append(invoices, invoice)
		}

		// 2. Nobody is charged until the finance team has looked at the invoices.
		text := fmt.Sprintf("%s: %d invoices are ready", month, len(invoices))
		if _, err := ctx.ExecuteTask(TellFinance, text).Get(); err != nil {
			return nil, err
		}
		if _, err := ctx.WaitForEvent[string]("approved"); err != nil {
			return nil, err
		}

		// 3. Fan out again: charge every customer at once.
		var paying []*orcher.TaskCall[bool]
		for _, invoice := range invoices {
			paying = append(paying, ctx.ExecuteTask(PayInvoice, invoice))
		}
		unpaid := []string{}
		for i, call := range paying {
			_, err := call.Get()
			if _, ok := errors.AsType[*orcher.TaskFailedError](err); ok {
				// A customer who can't pay doesn't stop the others.
				unpaid = append(unpaid, invoices[i])
			} else if err != nil {
				return nil, err
			}
		}

		_, err = ctx.ExecuteTask(TellFinance, fmt.Sprintf("%s: unpaid %v", month, unpaid)).Get()
		return unpaid, err
	})

// [end:billing]
