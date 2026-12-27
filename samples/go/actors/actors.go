// Package actors is the samples for content/guides/sdk/go/actors.mdx.
package actors

import (
	"context"
	"fmt"

	orcher "github.com/orcher-io/sdk-go"
)

// [start:define]
type Item struct {
	SKU      string `json:"sku"`
	Quantity int    `json:"quantity"`
}

var Cart = orcher.Actor("Cart")

var AddItem = Cart.Operation("add_item",
	func(ctx orcher.ActorContext, item Item) (int, error) {
		items, err := ctx.State().Update("items", func(items []Item) []Item {
			return append(items, item)
		})
		return len(items), err
	})

var CountItems = Cart.SharedOperation("count_items",
	func(ctx orcher.SharedActorContext, _ struct{}) (int, error) {
		items, _, err := ctx.State().Get[[]Item]("items")
		return len(items), err
	})

// [end:define]

// [start:client]
func fill(ctx context.Context, client *orcher.Client) error {
	cart := client.Actor(Cart, "user-42")

	count, err := cart.Invoke(ctx, AddItem, Item{SKU: "tea", Quantity: 2}) // an int
	if err != nil {
		return err
	}
	fmt.Println("items:", count)

	// The same, when the result is not needed.
	return cart.Send(ctx, AddItem, Item{SKU: "milk", Quantity: 1})
}

// [end:client]

// [start:elsewhere]
// The actor and its operation run on a worker written in TypeScript.
var Profile = orcher.Actor("Profile")

var Rename = Profile.Operation[string, bool]("rename", nil)

func rename(ctx context.Context, client *orcher.Client) (bool, error) {
	return client.Actor(Profile, "user-42").Invoke(ctx, Rename, "Maria")
}

// [end:elsewhere]

// [start:workflow]
type Shop struct {
	Client *orcher.Client
}

func (s *Shop) Restock(ctx orcher.TaskContext, userID string) (int, error) {
	return s.Client.Actor(Cart, userID).Invoke(ctx, AddItem, Item{SKU: "tea", Quantity: 1})
}

var Restock = orcher.TaskMethod("restock", (*Shop).Restock)

// [end:workflow]

// [start:stream]
var Chat = orcher.Actor("Chat")

var Say = Chat.Operation("say",
	func(ctx orcher.ActorContext, message string) (int, error) {
		for _, word := range []string{"You", "said", message} {
			if _, err := ctx.Stream("replies").Write(word); err != nil {
				return 0, err
			}
		}
		return ctx.State().Update("messages", func(n int) int { return n + 1 })
	})

func listen(ctx context.Context, client *orcher.Client) error {
	for chunk, err := range client.Actor(Chat, "room-1").Stream("replies").Chunks(ctx) {
		if err != nil {
			return err
		}
		word, err := chunk.Value[string]()
		if err != nil {
			return err
		}
		fmt.Println(word)
	}
	return nil
}

// [end:stream]
