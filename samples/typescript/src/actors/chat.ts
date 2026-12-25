// Streams of an actor.
// [start:stream]
import { Actor, ActorContext, Operation, type Client } from '@orcher/sdk';

@Actor({ name: 'Chat' })
export class Chat {
  @Operation()
  async say(ctx: ActorContext, message: string): Promise<number> {
    for (const word of ['You', 'said', message]) {
      await ctx.stream('replies').write(word);
    }
    const messages = ((await ctx.state.get<number>('messages')) ?? 0) + 1;
    await ctx.state.set('messages', messages);
    return messages;
  }
}

export async function listen(client: Client): Promise<void> {
  for await (const chunk of client.actorStream('Chat', 'room-1', 'replies')) {
    console.log(chunk.value);
  }
}
// [end:stream]
