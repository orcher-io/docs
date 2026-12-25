package firsttask

import (
	"context"
	"fmt"

	orcher "github.com/orcher-io/sdk-go"
)

// [start:stream-write]
var WriteAnswer = orcher.Task("write_answer",
	func(ctx orcher.TaskContext, prompt string) (string, error) {
		answer := ""
		for _, token := range generate(prompt) {
			if _, err := ctx.Stream("tokens").Write(token); err != nil {
				return "", err
			}
			answer += token
		}

		// Take these numbers from the provider's reply.
		ctx.RecordUsage(120, 40).FinishReason("stop").Cost(0.0041, "USD")
		return answer, nil
	})

// [end:stream-write]

// generate stands for a call to a model.
func generate(prompt string) []string {
	return []string{"You", " asked: ", prompt}
}

// [start:stream-read]
func ShowAnswer(ctx context.Context, handle *orcher.WorkflowHandle[string]) error {
	attempt := 1
	for chunk, err := range handle.Stream("tokens").Chunks(ctx) {
		if err != nil {
			return err
		}
		if chunk.Attempt != attempt {
			attempt = chunk.Attempt
			fmt.Println("\n(starting again)")
		}
		token, err := chunk.Value[string]()
		if err != nil {
			return err
		}
		fmt.Print(token)
	}
	return nil
}

// [end:stream-read]

// [start:stream-resume]
func ReadOn(ctx context.Context, handle *orcher.WorkflowHandle[string], offset uint64) (uint64, error) {
	tokens := handle.Stream("tokens").FromOffset(offset)
	chunk, ok, err := tokens.Next(ctx)
	if err != nil || !ok {
		return offset, err
	}
	token, err := chunk.Value[string]()
	fmt.Print(token)
	return tokens.NextOffset(), err
}

// [end:stream-resume]
