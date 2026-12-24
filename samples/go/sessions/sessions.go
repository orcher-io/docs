// Package sessions is the samples for content/guides/sdk/go/sessions.mdx.
package sessions

import (
	"errors"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// [start:session]
var Download = orcher.Task("download",
	func(ctx orcher.TaskContext, url string) (string, error) {
		// Save the file to this worker's disk.
		return "/tmp/" + ctx.RunID() + ".mp4", nil
	}).Timeout(10 * time.Minute)

var Transcode = orcher.Task("transcode",
	func(ctx orcher.TaskContext, path string) (string, error) {
		// Read the file from this worker's disk.
		return path + ".webm", nil
	}).Timeout(time.Hour)

var ProcessVideo = orcher.Workflow("process_video",
	func(ctx *orcher.WorkflowContext, url string) (string, error) {
		session, err := ctx.CreateSession(orcher.SessionOptions{
			CreationTimeout:  5 * time.Minute,
			ExecutionTimeout: 2 * time.Hour,
		})
		if err != nil {
			return "", err
		}
		defer session.Complete()

		path, err := session.ExecuteTask(Download, url).Get()
		if err != nil {
			return "", err
		}
		return session.ExecuteTask(Transcode, path).Get()
	})

// [end:session]

// [start:recover]
var ProcessVideoSafely = orcher.Workflow("process_video_safely",
	func(ctx *orcher.WorkflowContext, url string) (string, error) {
		var err error
		for range 3 {
			var video string
			video, err = onOneWorker(ctx, url)
			if _, failed := errors.AsType[*orcher.TaskFailedError](err); !failed {
				return video, err
			}
			// The worker may be gone: start over on a new session.
		}
		return "", err
	})

func onOneWorker(ctx *orcher.WorkflowContext, url string) (string, error) {
	session, err := ctx.CreateSession(orcher.SessionOptions{ExecutionTimeout: 2 * time.Hour})
	if err != nil {
		return "", err
	}
	defer session.Complete()

	// QueueTimeout gives up on a task that no worker starts.
	path, err := session.ExecuteTask(Download, url).QueueTimeout(time.Minute).Get()
	if err != nil {
		return "", err
	}
	return session.ExecuteTask(Transcode, path).QueueTimeout(time.Minute).Get()
}

// [end:recover]
