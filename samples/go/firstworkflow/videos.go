package firstworkflow

import (
	"context"
	"fmt"
	"strings"
	"time"

	orcher "github.com/orcher-io/sdk-go"
)

// A long job behind an upload: content/guides/use-cases/background-tasks/index.mdx.

var CheckVideo = orcher.Task("check_video",
	func(ctx orcher.TaskContext, videoID string) (bool, error) {
		// Ask your moderation service. True means that a person must look at it.
		return strings.Contains(videoID, "odd"), nil
	}).Retry(5)

// [start:convert]
type Conversion struct {
	VideoID string `json:"video_id"`
	Height  int    `json:"height"`
}

var Convert = orcher.Task("convert",
	func(ctx orcher.TaskContext, job Conversion) (bool, error) {
		// Read the video from your storage, convert it, and save the new file.
		fmt.Printf("%s converted to %dp\n", job.VideoID, job.Height)
		return true, nil
	}).Retry(5).Timeout(3 * time.Hour)

// [end:convert]

type SubtitleOrder struct {
	VideoID string `json:"video_id"`
	ReplyTo string `json:"reply_to"`
}

var OrderSubtitles = orcher.Task("order_subtitles",
	func(ctx orcher.TaskContext, order SubtitleOrder) (bool, error) {
		// Send the order. The service calls your webhook with ReplyTo when it is done.
		fmt.Println("subtitles ordered for", order.ReplyTo)
		return true, nil
	}).Retry(20)

type Publication struct {
	VideoID   string `json:"video_id"`
	Subtitles string `json:"subtitles"`
}

var Publish = orcher.Task("publish",
	func(ctx orcher.TaskContext, video Publication) (bool, error) {
		// Show the video on your website.
		fmt.Printf("%s published, subtitles %q\n", video.VideoID, video.Subtitles)
		return true, nil
	}).Retry(20)

var DeleteFiles = orcher.Task("delete_files",
	func(ctx orcher.TaskContext, videoID string) (bool, error) {
		// Delete the files from your storage, and tell the uploader.
		fmt.Println(videoID, "deleted")
		return true, nil
	}).Retry(20)

// [start:job]
var PublishVideo = orcher.Workflow("publish_video",
	func(ctx *orcher.WorkflowContext, videoID string) (string, error) {
		// 1. A model checks the video. If it isn't sure, a person decides.
		unsure, err := ctx.ExecuteTask(CheckVideo, videoID).Get()
		if err != nil {
			return "", err
		}
		if unsure {
			// Without an answer in two days, approved is false.
			approved, _, err := ctx.WaitForEventWithTimeout[bool]("review", 48*time.Hour)
			if err != nil {
				return "", err
			}
			if !approved {
				_, err := ctx.ExecuteTask(DeleteFiles, videoID).Get()
				return "rejected", err
			}
		}

		// 2. Convert to three sizes at the same time. Each can take hours.
		var sizes []*orcher.TaskCall[bool]
		for _, height := range []int{1080, 720, 480} {
			sizes = append(sizes, ctx.ExecuteTask(Convert, Conversion{videoID, height}))
		}
		for _, size := range sizes {
			if _, err := size.Get(); err != nil {
				return "", err
			}
		}

		// 3. Another company writes the subtitles, and calls you when they are done.
		order := SubtitleOrder{videoID, ctx.WorkflowID()}
		if _, err := ctx.ExecuteTask(OrderSubtitles, order).Get(); err != nil {
			return "", err
		}
		subtitles, _, err := ctx.WaitForEventWithTimeout[string]("subtitles", 24*time.Hour)
		if err != nil {
			return "", err
		}

		// 4. Publish, without subtitles if they didn't come in a day.
		_, err = ctx.ExecuteTask(Publish, Publication{videoID, subtitles}).Get()
		return "published", err
	})

// [end:job]

// [start:start]
// Call this when the upload is complete.
func VideoUploaded(ctx context.Context, client *orcher.Client, videoID string) error {
	_, err := client.StartWorkflow(ctx, PublishVideo, videoID, orcher.StartWorkflowOptions{
		WorkflowID: "video-" + videoID,
		TaskQueue:  "videos",
	})
	return err // Don't wait for the result. Answer the user.
}

// [end:start]
