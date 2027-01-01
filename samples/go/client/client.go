// Package client is the samples for content/guides/sdk/go/client.mdx.
package client

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

type Order struct {
	ID string `json:"id"`
}

var ProcessOrder = orcher.Workflow("process_order",
	func(ctx *orcher.WorkflowContext, order Order) (string, error) { return order.ID, nil })

var GetStatus = orcher.Query[struct{}, string]("get_status", nil)

var ChangeAddress = orcher.Update[string, bool]("change_address", nil)

// [start:environment]
func connectFromEnvironment(ctx context.Context) (*orcher.Client, error) {
	// ORCHER_SERVER_URL, ORCHER_NAMESPACE and ORCHER_API_KEY say where to connect.
	return orcher.NewClient(ctx, orcher.ClientConfig{})
}

// [end:environment]

// [start:connect]
func connect(ctx context.Context) (*orcher.Client, error) {
	return orcher.NewClient(ctx, orcher.ClientConfig{
		ServerURL: "https://orcher.example.com",
		Namespace: "production",
		APIKey:    os.Getenv("PRODUCTION_ORCHER_KEY"),
	})
}

// [end:connect]

// [start:tls]
func connectWithCertificates(ctx context.Context) (*orcher.Client, error) {
	ca, err := os.ReadFile("/etc/orcher/ca.pem")
	if err != nil {
		return nil, err
	}
	cert, err := os.ReadFile("/etc/orcher/client.pem")
	if err != nil {
		return nil, err
	}
	key, err := os.ReadFile("/etc/orcher/client-key.pem")
	if err != nil {
		return nil, err
	}
	return orcher.NewClient(ctx, orcher.ClientConfig{
		ServerURL: "https://orcher.internal:50051",
		TLS:       &orcher.TLSConfig{CACert: ca, ClientCert: cert, ClientKey: key},
	})
}

// [end:tls]

// [start:start]
func start(ctx context.Context, client *orcher.Client) (string, error) {
	handle, err := client.StartWorkflow(ctx, ProcessOrder, Order{ID: "42"},
		orcher.StartWorkflowOptions{
			WorkflowID:               "order-42",
			TaskQueue:                "orders",
			WorkflowExecutionTimeout: 24 * time.Hour,
		})
	if err != nil {
		return "", err
	}
	return handle.Result(ctx)
}

// [end:start]

// [start:start-once]
func startOnce(ctx context.Context, client *orcher.Client, order Order) (*orcher.WorkflowHandle[string], error) {
	id := "order-" + order.ID
	handle, err := client.StartWorkflow(ctx, ProcessOrder, order, orcher.StartWorkflowOptions{
		WorkflowID:            id,
		TaskQueue:             "orders",
		WorkflowIDReusePolicy: orcher.RejectDuplicate,
	})
	if taken, ok := errors.AsType[*orcher.WorkflowError](err); ok && taken.Code == orcher.CodeWorkflowAlreadyExists {
		return client.GetWorkflowHandle(ProcessOrder, id), nil
	}
	return handle, err
}

// [end:start-once]

// [start:retry]
func startWithRetries(ctx context.Context, client *orcher.Client) (*orcher.WorkflowHandle[string], error) {
	return client.StartWorkflow(ctx, ProcessOrder, Order{ID: "42"}, orcher.StartWorkflowOptions{
		TaskQueue:   "orders",
		RetryPolicy: &orcher.RetryPolicy{MaxAttempts: 3, InitialInterval: time.Minute},
	})
}

// [end:retry]

// [start:cron]
func everyMorning(ctx context.Context, client *orcher.Client) (*orcher.WorkflowHandle[string], error) {
	return client.StartWorkflow(ctx, ProcessOrder, Order{ID: "daily"}, orcher.StartWorkflowOptions{
		WorkflowID:   "daily-order",
		TaskQueue:    "orders",
		CronSchedule: "0 9 * * *",
	})
}

// [end:cron]

// [start:handle]
func work(ctx context.Context, client *orcher.Client) error {
	handle := client.GetWorkflowHandle(ProcessOrder, "order-42")

	if err := handle.SendEvent(ctx, "packed", true); err != nil {
		return err
	}
	status, err := handle.Query(ctx, GetStatus, struct{}{}) // a string
	if err != nil {
		return err
	}
	changed, err := handle.Update(ctx, ChangeAddress, "1 New Street") // a bool
	if err != nil {
		return err
	}
	slog.Info("order", "status", status, "address changed", changed)
	return nil
}

// [end:handle]

// [start:update-id]
// changeAddress is called once for each request that reaches one of your servers.
func changeAddress(ctx context.Context, client *orcher.Client, requestID, address string) (bool, error) {
	handle := client.GetWorkflowHandle(ProcessOrder, "order-42")
	return handle.UpdateWithOptions(ctx, ChangeAddress, address, orcher.UpdateOptions{UpdateID: requestID})
}

// [end:update-id]

// [start:stop]
func stop(ctx context.Context, client *orcher.Client) error {
	handle := client.GetWorkflowHandle(ProcessOrder, "order-42")

	// Ask the workflow to cancel, and give it a minute to clean up.
	if err := handle.CancelWithOptions(ctx, orcher.CancelOptions{CleanupTimeout: time.Minute}); err != nil {
		return err
	}

	// Or end another at once.
	return client.GetWorkflowHandle(ProcessOrder, "order-43").Terminate(ctx, "created by mistake")
}

// [end:stop]

// [start:deadline]
func waitBriefly(ctx context.Context, handle *orcher.WorkflowHandle[string]) (string, error) {
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	result, err := handle.Result(ctx)
	if errors.Is(err, context.DeadlineExceeded) {
		return "still running", nil // the workflow goes on
	}
	return result, err
}

// [end:deadline]

// [start:reset]
func reset(ctx context.Context, client *orcher.Client) (string, error) {
	runID, err := client.GetWorkflowHandle(ProcessOrder, "order-42").Reset(ctx, 12, "fixed the tax rate")
	if err != nil {
		return "", err
	}
	return client.GetWorkflowHandle(ProcessOrder, "order-42").ForRun(runID).Result(ctx)
}

// [end:reset]

// [start:list]
func listFailed(ctx context.Context, client *orcher.Client) error {
	options := orcher.ListWorkflowsOptions{
		WorkflowType: "process_order",
		Statuses:     []orcher.WorkflowStatus{orcher.StatusFailed},
	}
	for {
		page, err := client.ListWorkflows(ctx, options)
		if err != nil {
			return err
		}
		for _, workflow := range page.Workflows {
			fmt.Println(workflow.WorkflowID, workflow.Status, workflow.StartTime)
		}
		if len(page.NextPageToken) == 0 {
			return nil
		}
		options.PageToken = page.NextPageToken
	}
}

// [end:list]

// [start:stream]
func printTokens(ctx context.Context, handle *orcher.WorkflowHandle[string]) error {
	for chunk, err := range handle.Stream("tokens").Chunks(ctx) {
		if err != nil {
			return err
		}
		token, err := chunk.Value[string]()
		if err != nil {
			return err
		}
		fmt.Print(token)
	}
	return nil // the run has ended
}

// [end:stream]

// [start:namespaces]
func addCustomer(ctx context.Context, client *orcher.Client, customer, email string) error {
	// Orders of this customer stay readable for 90 days after they end.
	_, err := client.CreateNamespace(ctx, customer, orcher.CreateNamespaceOptions{
		Description:   "Orders of " + customer,
		OwnerEmail:    email,
		RetentionDays: 90,
	})
	return err
}

func closeAccount(ctx context.Context, client *orcher.Client, customer string) error {
	// No new orders. Those that are open go on to their end.
	return client.DeprecateNamespace(ctx, customer)
}

// [end:namespaces]

// [start:errors]
func explain(ctx context.Context, handle *orcher.WorkflowHandle[string]) string {
	_, err := handle.Result(ctx)
	if workflow, ok := errors.AsType[*orcher.WorkflowError](err); ok {
		switch workflow.Code {
		case orcher.CodeWorkflowNotFound:
			return "no such workflow"
		case orcher.CodeWorkflowCanceled:
			return "it was cancelled"
		default:
			return workflow.Message
		}
	}
	if call, ok := errors.AsType[*orcher.ClientError](err); ok {
		return fmt.Sprintf("%s, try again: %v", call.Code, call.Retryable)
	}
	if err != nil {
		return err.Error() // such as context.DeadlineExceeded
	}
	return "it completed"
}

// [end:errors]

// [start:encryption]
func encrypted(ctx context.Context, key []byte) (*orcher.Client, *orcher.Worker, error) {
	encryption := &orcher.Encryption{Key: key, KeyID: "2026-12"}
	client, err := orcher.NewClient(ctx, orcher.ClientConfig{Encryption: encryption})
	if err != nil {
		return nil, nil, err
	}
	worker, err := orcher.NewWorkerBuilder().Encryption(encryption).TaskQueue("orders").Build(ctx)
	return client, worker, err
}

// [end:encryption]

// [start:rotation]
func rotated(oldKey, newKey []byte) *orcher.Encryption {
	return &orcher.Encryption{
		Key:            newKey,
		KeyID:          "2027",
		DecryptionKeys: map[string][]byte{"2026": oldKey},
	}
}

// [end:rotation]

// [start:reject]
func onlyEncrypted(ctx context.Context, key []byte) (*orcher.Client, *orcher.Worker, error) {
	encryption := &orcher.Encryption{Key: key, RejectUnencrypted: true}
	client, err := orcher.NewClient(ctx, orcher.ClientConfig{Encryption: encryption})
	if err != nil {
		return nil, nil, err
	}
	worker, err := orcher.NewWorkerBuilder().Encryption(encryption).TaskQueue("orders").Build(ctx)
	return client, worker, err
}

// [end:reject]

// [start:compression]
func compressed(ctx context.Context, encryption *orcher.Encryption) (*orcher.Client, *orcher.Worker, error) {
	client, err := orcher.NewClient(ctx, orcher.ClientConfig{Encryption: encryption, Compression: orcher.Gzip})
	if err != nil {
		return nil, nil, err
	}
	worker, err := orcher.NewWorkerBuilder().
		Encryption(encryption).
		Compression(orcher.Gzip).
		TaskQueue("orders").
		Build(ctx)
	return client, worker, err
}

// [end:compression]
