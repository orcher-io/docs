package firstworkflow

import (
	"fmt"
	"strings"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// A payment that takes a month: content/guides/use-cases/financial-workflows/index.mdx.

type Notice struct {
	PlanID string `json:"plan_id"`
	Text   string `json:"text"`
}

var CheckRisk = orcher.Task("check_risk",
	func(ctx orcher.TaskContext, planID string) (int, error) {
		// Ask your risk service. Return a score from 0 to 100.
		if strings.HasPrefix(planID, "risky") {
			return 90, nil
		}
		return 10, nil
	}).Retry(10)

var AskRiskTeam = orcher.Task("ask_risk_team",
	func(ctx orcher.TaskContext, planID string) (bool, error) {
		// Open a case for the risk team, with a link to the plan.
		fmt.Printf("%s: please review\n", planID)
		return true, nil
	}).Retry(10)

var EmailCustomer = orcher.Task("email_customer",
	func(ctx orcher.TaskContext, notice Notice) (bool, error) {
		// Send an email to the customer who owns the plan.
		fmt.Printf("%s: %s\n", notice.PlanID, notice.Text)
		return true, nil
	}).Retry(10)

// [start:charge]
var ChargePlan = orcher.Task("charge_plan",
	func(ctx orcher.TaskContext, paymentID string) (bool, error) {
		// Send the payment ID to the payment service as the idempotency key.
		// Return true if the card was charged, and false if it was declined.
		// If the service doesn't answer, return an error. The task then runs again.
		if strings.HasPrefix(paymentID, "no-money") {
			fmt.Printf("%s: declined\n", paymentID)
			return false, nil
		}
		fmt.Printf("%s: charged\n", paymentID)
		return true, nil
	}).Retry(10)

// [end:charge]

var SuspendPlan = orcher.Task("suspend_plan",
	func(ctx orcher.TaskContext, planID string) (bool, error) {
		fmt.Printf("%s: suspended\n", planID)
		return true, nil
	}).Retry(10)

var RefundPlan = orcher.Task("refund_plan",
	func(ctx orcher.TaskContext, paymentID string) (bool, error) {
		// Refund by payment ID, so that a second try doesn't refund twice.
		fmt.Printf("%s: refunded\n", paymentID)
		return true, nil
	}).Retry(10)

// [start:renewal]
const oneDay = 24 * time.Hour

var RenewPlan = orcher.Workflow("renew_plan",
	func(ctx *orcher.WorkflowContext, planID string) (string, error) {
		tell := func(text string) error {
			_, err := ctx.ExecuteTask(EmailCustomer, Notice{planID, text}).Get()
			return err
		}

		// 1. A person looks at risky payments. No answer means no.
		score, err := ctx.ExecuteTask(CheckRisk, planID).Get()
		if err != nil {
			return "", err
		}
		if score > 80 {
			if _, err := ctx.ExecuteTask(AskRiskTeam, planID).Get(); err != nil {
				return "", err
			}
			approved, _, err := ctx.WaitForEventWithTimeout[bool]("reviewed", 2*oneDay)
			if err != nil {
				return "", err
			}
			if !approved {
				return "refused", nil
			}
		}

		// 2. Charge the card. If it is declined, wait for a new card and try again.
		var paid bool
		var paymentID string
		for attempt := 1; attempt <= 3 && !paid; attempt++ {
			if attempt > 1 {
				if err := tell("Your card was declined. Please check it."); err != nil {
					return "", err
				}
				_, _, err := ctx.WaitForEventWithTimeout[string]("card_updated", 3*oneDay)
				if err != nil {
					return "", err
				}
			}
			paymentID = fmt.Sprintf("%s-%d", planID, attempt)
			paid, err = ctx.ExecuteTask(ChargePlan, paymentID).Get()
			if err != nil {
				return "", err
			}
		}
		if !paid {
			_, err := ctx.ExecuteTask(SuspendPlan, planID).Get()
			return "suspended", err
		}
		if err := tell("Thank you for your payment"); err != nil {
			return "", err
		}

		// 3. The customer can ask for a refund for 30 days.
		_, refund, err := ctx.WaitForEventWithTimeout[string]("refund", 30*oneDay)
		if err != nil {
			return "", err
		}
		if !refund {
			return "paid", nil
		}
		if _, err := ctx.ExecuteTask(RefundPlan, paymentID).Get(); err != nil {
			return "", err
		}
		return "refunded", tell("Your money is on its way")
	})

// [end:renewal]
