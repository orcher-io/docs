package firstworkflow

import (
	"cmp"
	"context"
	"fmt"
	"os"
	"strconv"

	orcher "github.com/orcher-io/sdk-go"
)

// One insurance claim, three kinds of machines: content/guides/operations/queue/index.mdx.

type ClaimPayment struct {
	ClaimID string `json:"claim_id"`
	Cents   int    `json:"cents"`
}

var ReadPhotos = orcher.Task("read_photos",
	func(ctx orcher.TaskContext, claimID string) (int, error) {
		// Run your model on the photos here.
		fmt.Println(claimID + ": photos read")
		return 120_000, nil
	}).Retry(5)

var SendPayment = orcher.Task("send_payment",
	func(ctx orcher.TaskContext, payment ClaimPayment) (bool, error) {
		// Call the bank here, with the claim ID as the idempotency key.
		fmt.Printf("%s: paid %d\n", payment.ClaimID, payment.Cents)
		return true, nil
	}).Retry(10)

var WriteLetter = orcher.Task("write_letter",
	func(ctx orcher.TaskContext, claimID string) (bool, error) {
		fmt.Println(claimID + ": letter sent")
		return true, nil
	}).Retry(10)

// [start:claim]
var SettleClaim = orcher.Workflow("settle_claim",
	func(ctx *orcher.WorkflowContext, claimID string) (bool, error) {
		// 1. Machines with a graphics card look at the photos.
		cents, err := ctx.ExecuteChildWorkflow(EstimateDamage, claimID).TaskQueue("gpu").Get()
		if err != nil {
			return false, err
		}

		// 2. Only the machines in the payments network can reach the bank.
		payment := ClaimPayment{claimID, cents}
		_, err = ctx.ExecuteChildWorkflow(PayClaim, payment).TaskQueue("payments").Get()
		if err != nil {
			return false, err
		}

		// 3. A task runs on the queue of its own workflow, here "claims".
		return ctx.ExecuteTask(WriteLetter, claimID).Get()
	})

var EstimateDamage = orcher.Workflow("estimate_damage",
	func(ctx *orcher.WorkflowContext, claimID string) (int, error) {
		return ctx.ExecuteTask(ReadPhotos, claimID).Get()
	})

var PayClaim = orcher.Workflow("pay_claim",
	func(ctx *orcher.WorkflowContext, payment ClaimPayment) (bool, error) {
		return ctx.ExecuteTask(SendPayment, payment).Get()
	})

// [end:claim]

// [start:worker]
func RunWorker(ctx context.Context) error {
	// The same program runs everywhere. Its settings say which work it takes.
	atOnce, err := strconv.Atoi(cmp.Or(os.Getenv("MAX_TASKS"), "100"))
	if err != nil {
		return err
	}
	worker, err := orcher.NewWorkerBuilder().
		ServerURL("http://localhost:50051").
		TaskQueue(cmp.Or(os.Getenv("TASK_QUEUE"), "claims")).
		MaxConcurrentTasks(atOnce).
		Build(ctx)
	if err != nil {
		return err
	}
	return worker.Run(ctx)
}

// [end:worker]
