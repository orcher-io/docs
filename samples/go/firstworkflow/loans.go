package firstworkflow

import (
	"fmt"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// A process that takes weeks: content/guides/patterns/long-running/index.mdx.

type Message struct {
	To   string `json:"to"`
	Text string `json:"text"`
}

var Tell = orcher.Task("tell",
	func(ctx orcher.TaskContext, message Message) (bool, error) {
		// Send an email, or a message in your office chat.
		fmt.Printf("to the %s: %s\n", message.To, message.Text)
		return true, nil
	}).Retry(20)

var CheckCredit = orcher.Task("check_credit",
	func(ctx orcher.TaskContext, documents string) (int, error) {
		// Ask the credit agency. Return the score.
		fmt.Println("credit checked with", documents)
		return 712, nil
	}).Retry(20)

var PayOut = orcher.Task("pay_out",
	func(ctx orcher.TaskContext, loanID string) (bool, error) {
		// Tell the bank to send the money. Use the loan ID as the payment
		// reference, so that a second try doesn't pay twice.
		fmt.Printf("loan %s paid out\n", loanID)
		return true, nil
	}).Retry(20)

// [start:loan]
const day = 24 * time.Hour

var BusinessLoan = orcher.Workflow("business_loan",
	func(ctx *orcher.WorkflowContext, loanID string) (string, error) {
		tell := func(to, text string) error {
			_, err := ctx.ExecuteTask(Tell, Message{to, text}).Get()
			return err
		}

		// 1. Ask for the documents, and remind the customer every 5 days.
		var documents string
		var arrived bool
		for _, text := range []string{"Send us your documents", "We still need them", "Last reminder"} {
			err := tell("customer", text)
			if err != nil {
				return "", err
			}
			documents, arrived, err = ctx.WaitForEventWithTimeout[string]("documents", 5*day)
			if err != nil {
				return "", err
			}
			if arrived {
				break
			}
		}
		if !arrived {
			return "no documents", nil
		}

		// 2. Check the credit, and let a person decide. After 2 days, ask the manager.
		score, err := ctx.ExecuteTask(CheckCredit, documents).Get()
		if err != nil {
			return "", err
		}
		var approved, decided bool
		for _, person := range []string{"loan officer", "manager"} {
			question := fmt.Sprintf("Loan %s, score %d. Do we approve it?", loanID, score)
			if err := tell(person, question); err != nil {
				return "", err
			}
			approved, decided, err = ctx.WaitForEventWithTimeout[bool]("decision", 2*day)
			if err != nil {
				return "", err
			}
			if decided {
				break
			}
		}
		if !approved {
			return "declined", tell("customer", "We can't offer a loan")
		}

		// 3. The offer is good for 30 days.
		if err := tell("customer", "Please sign the offer"); err != nil {
			return "", err
		}
		_, signed, err := ctx.WaitForEventWithTimeout[string]("signed", 30*day)
		if err != nil {
			return "", err
		}
		if !signed {
			return "offer expired", nil
		}

		// 4. Send the money.
		_, err = ctx.ExecuteTask(PayOut, loanID).Get()
		return "paid out", err
	})

// [end:loan]
