// The samples for content/guides/sdk/java/actors.mdx.
package shop;

import io.orcher.Actor;
import io.orcher.ActorContext;
import io.orcher.Client;
import io.orcher.Operation;
import io.orcher.SharedActorContext;
import io.orcher.StreamChunk;
import io.orcher.Task;
import io.orcher.TaskContext;
import io.orcher.TypeOf;

import java.util.ArrayList;
import java.util.List;

public class Actors {
    // [start:define]
    public record Item(String sku, int quantity) {}

    @Actor
    static class Cart {
        private static final TypeOf<List<Item>> ITEMS = new TypeOf<>() {};

        @Operation
        int addItem(ActorContext ctx, Item item) {
            var items = new ArrayList<>(ctx.state().get("items", ITEMS).orElse(List.of()));
            items.add(item);
            ctx.state().set("items", items);
            return items.size();
        }

        @Operation(mode = Operation.Mode.SHARED)
        int countItems(SharedActorContext ctx) {
            return ctx.state().get("items", ITEMS).orElse(List.of()).size();
        }
    }

    // [end:define]

    // [start:names]
    public record Withdrawal(String paymentId, int cents) {}

    /** What the card holds, kept as one value, so that it changes as a whole. */
    public record Card(int cents, List<String> payments) {}

    @Actor(name = "gift_card")
    static class GiftCard {
        /** False when there is not enough money on the card. */
        @Operation(name = "withdraw")
        boolean takeMoney(ActorContext ctx, Withdrawal withdrawal) {
            var card = ctx.state().get("card", Card.class).orElse(new Card(0, List.of()));
            if (card.payments().contains(withdrawal.paymentId())) {
                return true; // The caller asked twice. Take the money once.
            }
            if (card.cents() < withdrawal.cents()) {
                return false;
            }
            var payments = new ArrayList<>(card.payments());
            payments.add(withdrawal.paymentId());
            ctx.state().set("card", new Card(card.cents() - withdrawal.cents(), payments));
            return true;
        }
    }

    // [end:names]

    // [start:client]
    static void fill(Client client) {
        var cart = client.actor(Cart.class, "user-42");

        cart.invoke(Cart::addItem, new Item("tea", 2));
        int count = cart.invoke(Cart::countItems);
        System.out.println("items: " + count);
    }

    // [end:client]

    // [start:elsewhere]
    /** Runs on a worker written in TypeScript. */
    @Actor
    interface Profile {
        @Operation
        boolean rename(ActorContext ctx, String name);
    }

    static boolean rename(Client client) {
        return client.actor(Profile.class, "user-42").invoke(Profile::rename, "Maria");
    }

    // [end:elsewhere]

    // [start:workflow]
    record Shop(Client client) {
        @Task
        int restock(TaskContext ctx, String userId) {
            return client.actor(Cart.class, userId).invoke(Cart::addItem, new Item("tea", 1));
        }
    }

    // [end:workflow]

    // [start:stream]
    @Actor
    static class Chat {
        @Operation
        int say(ActorContext ctx, String message) {
            for (String word : List.of("You", "said", message)) {
                ctx.stream("replies").write(word);
            }
            return ctx.state().update("messages", Integer.class, 0, n -> n + 1);
        }
    }

    static void listen(Client client) {
        for (StreamChunk chunk : client.actor(Chat.class, "room-1").stream("replies")) {
            System.out.println(chunk.value(String.class));
        }
    }
    // [end:stream]
}
