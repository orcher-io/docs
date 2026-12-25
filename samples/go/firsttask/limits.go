package firsttask

import (
	"net/http"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// [start:limit-call]
var Answer = orcher.Workflow("answer",
	func(ctx *orcher.WorkflowContext, question string) (string, error) {
		// About 4 characters are one token, and the reply takes up to 500.
		expected := uint64(len(question)/4 + 500)
		return ctx.ExecuteTask(AskModel, question).RateLimit("openai", expected).Get()
	})

// [end:limit-call]

type reply struct {
	Status      int
	RetryAfter  int
	Text        string
	TotalTokens uint64
}

func callProvider(prompt string) (reply, error) {
	return reply{Status: 200, Text: "You asked: " + prompt, TotalTokens: 120}, nil
}

// [start:limit-task]
var AskModel = orcher.Task("ask_model",
	func(ctx orcher.TaskContext, prompt string) (string, error) {
		reply, err := callProvider(prompt)
		if err != nil {
			return "", err
		}
		if reply.Status == http.StatusTooManyRequests {
			wait := time.Duration(reply.RetryAfter) * time.Second
			return "", orcher.NewRateLimitedError(wait, "the provider is busy")
		}

		ctx.RecordRateLimitUse(reply.TotalTokens)
		return reply.Text, nil
	})

// [end:limit-task]
