// A storm closes an airport: content/guides/patterns/parent-child/index.mdx.
import {
  ChildWorkflowFailedError,
  Duration,
  task,
  workflow,
  type TaskContext,
  type WorkflowContext,
} from '@orcher/sdk';

export const listBookings = task({
  name: 'list_bookings',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, flight: string): Promise<string[]> => {
    // Read them from your booking system.
    return ['maria', 'daniel', 'sofia', 'no-phone'].map((name) => `${flight}-${name}`);
  },
});

export const findPlane = task({
  name: 'find_plane',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, flight: string): Promise<string> => {
    // Ask the planning system for a plane with enough seats.
    return `${flight}B tomorrow at 08:00`;
  },
});

export const sendText = task({
  name: 'send_text',
  retryPolicy: { maxAttempts: 3 },
  execute: async (
    _ctx: TaskContext,
    { booking, text }: { booking: string; text: string }
  ): Promise<void> => {
    if (booking.endsWith('no-phone')) throw new Error('this booking has no phone number');
    console.log(`${booking}: ${text}`);
  },
});

export const bookSeat = task({
  name: 'book_seat',
  retryPolicy: { maxAttempts: 10 },
  execute: async (
    _ctx: TaskContext,
    { booking, flight }: { booking: string; flight: string }
  ): Promise<void> => {
    console.log(`${booking}: has a seat on ${flight}`);
  },
});

export const payBack = task({
  name: 'pay_back',
  retryPolicy: { maxAttempts: 10 },
  execute: async (_ctx: TaskContext, booking: string): Promise<void> => {
    // Send the booking along, so that the bank pays only once.
    console.log(`${booking}: has the money back`);
  },
});

// [start:passenger]
export const helpPassenger = workflow({
  name: 'help_passenger',
  run: async (ctx: WorkflowContext, booking: string): Promise<string> => {
    let text = 'Your flight is cancelled. We are looking for another one.';
    await ctx.executeTask(sendText, { booking, text });

    // The parent sends this event as soon as it has found another plane.
    const flight = await ctx.waitForEvent<string>('new_flight');
    text = `You can take ${flight}. Is that fine, or do you want your money back?`;
    await ctx.executeTask(sendText, { booking, text });

    // The answer comes from the airline's app. No answer means yes.
    const answer = await ctx.waitForEventWithTimeout<string>('answer', Duration.fromHours(3));

    if (answer === 'refund') {
      await ctx.executeTask(payBack, booking);
      return 'refunded';
    }
    await ctx.executeTask(bookSeat, { booking, flight });
    return 'flying';
  },
});
// [end:passenger]

// [start:flight]
export interface Report {
  flying: number;
  refunded: number;
  /** Bookings and flights that a person has to look at. */
  help: string[];
}

export const cancelFlight = workflow({
  name: 'cancel_flight',
  run: async (ctx: WorkflowContext, flight: string): Promise<Report> => {
    // 1. Start a child for each booking. This doesn't wait for them to finish.
    const bookings = await ctx.executeTask(listBookings, flight);
    const children = [];
    for (const booking of bookings) {
      const child = await ctx
        .startChildWorkflow<string>('help_passenger', booking)
        .workflowId(booking);
      children.push({ booking, child });
    }

    // 2. Find another plane, and tell all the children about it.
    const newFlight = await ctx.executeTask(findPlane, flight);
    for (const { child } of children) {
      await child.sendEvent('new_flight', newFlight);
    }

    // 3. Wait for each child. One that failed doesn't stop the others.
    const report: Report = { flying: 0, refunded: 0, help: [] };
    for (const { booking, child } of children) {
      try {
        if ((await child.result()) === 'flying') report.flying += 1;
        else report.refunded += 1;
      } catch (err) {
        if (!(err instanceof ChildWorkflowFailedError)) throw err;
        report.help.push(booking);
      }
    }
    return report;
  },
});
// [end:flight]

// [start:airport]
export const closeAirport = workflow({
  name: 'close_airport',
  run: async (ctx: WorkflowContext, flights: string[]): Promise<Report> => {
    // Start a child for each flight. Each of them starts its own children.
    const children = [];
    for (const flight of flights) {
      const child = await ctx
        .startChildWorkflow<Report>('cancel_flight', flight)
        .workflowId(`cancel-${flight}`);
      children.push({ flight, child });
    }

    // Add up the reports of all the flights.
    const total: Report = { flying: 0, refunded: 0, help: [] };
    for (const { flight, child } of children) {
      try {
        const report = await child.result();
        total.flying += report.flying;
        total.refunded += report.refunded;
        total.help.push(...report.help);
      } catch (err) {
        if (!(err instanceof ChildWorkflowFailedError)) throw err;
        total.help.push(flight);
      }
    }
    return total;
  },
});
// [end:airport]
