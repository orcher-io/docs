package firstworkflow

import (
	"context"
	"fmt"

	orcher "github.com/orcher-io/sdk-go"
)

// Work after the response: content/guides/use-cases/background-tasks/index.mdx.

// [start:job]
var MakeThumbnail = orcher.Task("make_thumbnail",
	func(ctx orcher.TaskContext, photoID string) (string, error) {
		// Read the photo from your storage, and save a small copy next to it.
		return photoID + "-small.jpg", nil
	}).Retry(5)

var ShowPhoto = orcher.Task("show_photo",
	func(ctx orcher.TaskContext, thumbnail string) (bool, error) {
		// Mark the photo as ready in your database.
		fmt.Println(thumbnail, "is ready")
		return true, nil
	}).Retry(5)

var ProcessPhoto = orcher.Workflow("process_photo",
	func(ctx *orcher.WorkflowContext, photoID string) (bool, error) {
		thumbnail, err := ctx.ExecuteTask(MakeThumbnail, photoID).Get()
		if err != nil {
			return false, err
		}
		return ctx.ExecuteTask(ShowPhoto, thumbnail).Get()
	})

// [end:job]

// [start:start]
// Call this from the handler of your upload request.
func PhotoUploaded(ctx context.Context, client *orcher.Client, photoID string) error {
	_, err := client.StartWorkflow(ctx, ProcessPhoto, photoID, orcher.StartWorkflowOptions{
		WorkflowID: "photo-" + photoID,
		TaskQueue:  "photos",
	})
	return err // Don't wait for the result. Answer the user.
}

// [end:start]
