package main

import (
	"context"
	"errors"
	"log/slog"
	"os"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

var Resize = orcher.Task("resize",
	func(ctx orcher.TaskContext, url string) (string, error) { return url + "?w=640", nil })

// [start:tuning]
func tuned(ctx context.Context) (*orcher.Worker, error) {
	return orcher.NewWorkerBuilder().
		TaskQueue("images").
		MaxConcurrentTasks(20).
		TaskPollerCount(8).
		MaxLiveRuns(500).
		ShutdownGraceTime(2 * time.Minute).
		VersionID("2026-12-23").
		Logger(slog.New(slog.NewJSONHandler(os.Stderr, nil))).
		Build(ctx)
}

// [end:tuning]

// [start:release]
func released(ctx context.Context) (*orcher.Worker, error) {
	return orcher.NewWorkerBuilder().
		TaskQueue("orders").
		VersionID("v1.4.2-abc123").
		Build(ctx)
}

// [end:release]

// [start:several]
func runBoth(ctx context.Context) error {
	greetings, err := orcher.NewWorkerBuilder().TaskQueue("greetings").Workflows(Greet).Build(ctx)
	if err != nil {
		return err
	}
	images, err := orcher.NewWorkerBuilder().TaskQueue("images").Tasks(Resize).Build(ctx)
	if err != nil {
		return err
	}

	// When one stops, stop the other.
	ctx, stop := context.WithCancel(ctx)
	defer stop()
	results := make(chan error, 2)
	for _, worker := range []*orcher.Worker{greetings, images} {
		go func() {
			defer stop()
			results <- worker.Run(ctx)
		}()
	}
	return errors.Join(<-results, <-results)
}

// [end:several]

// [start:interceptor]
var Timing = orcher.Interceptor{
	Name: "timing",
	Task: func(ctx orcher.TaskContext, input any, next orcher.TaskNext) (any, error) {
		start := time.Now()
		result, err := next(ctx, input)
		ctx.Logger().Info("task ran", "took", time.Since(start), "error", err)
		return result, err
	},
}

func timed(ctx context.Context) (*orcher.Worker, error) {
	return orcher.NewWorkerBuilder().TaskQueue("images").Interceptor(Timing).Build(ctx)
}

// [end:interceptor]

// [start:plugin]
// Generate is what workflows call. The plugin gives a worker its function.
var Generate = orcher.Task[string, string]("ai.generate", nil)

type Models struct {
	APIKey  string
	Timeout time.Duration
}

func (m *Models) Name() string { return "ai" }

func (m *Models) Setup(setup *orcher.PluginSetup) error {
	setup.Task(Generate, m.generate).Timeout(m.Timeout)
	return nil
}

func (m *Models) generate(ctx orcher.TaskContext, prompt string) (string, error) {
	// Call your model here, with m.APIKey.
	return "an answer to " + prompt, nil
}

func withModels(ctx context.Context) (*orcher.Worker, error) {
	return orcher.NewWorkerBuilder().
		TaskQueue("chat").
		Plugin(&Models{APIKey: os.Getenv("MODEL_API_KEY"), Timeout: time.Minute}).
		Build(ctx)
}

// [end:plugin]
