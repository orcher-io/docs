// Undoing finished steps: content/guides/patterns/saga/index.mdx.
// [start:saga]
import { Saga, task, workflow, type TaskContext, type WorkflowContext } from '@orcher/sdk';

export const bookHotel = task({
  name: 'book_hotel',
  retryPolicy: { maxAttempts: 3 },
  execute: async (_ctx: TaskContext, tripId: string): Promise<string> => {
    // Book the hotel here, and give the hotel your trip ID.
    return `hotel for ${tripId}`;
  },
});

export const cancelHotel = task({
  name: 'cancel_hotel',
  retryPolicy: { maxAttempts: 20 },
  execute: async (_ctx: TaskContext, tripId: string): Promise<void> => {
    // Cancel by trip ID. If there is no such booking, that's fine.
    console.log(`hotel cancelled for ${tripId}`);
  },
});

export const bookFlight = task({
  name: 'book_flight',
  retryPolicy: { maxAttempts: 3 },
  execute: async (_ctx: TaskContext, tripId: string): Promise<string> => {
    // Book the flight here.
    if (tripId === 'full') {
      throw new Error('no seats left');
    }
    return `flight for ${tripId}`;
  },
});

export const cancelFlight = task({
  name: 'cancel_flight',
  retryPolicy: { maxAttempts: 20 },
  execute: async (_ctx: TaskContext, tripId: string): Promise<void> => {
    console.log(`flight cancelled for ${tripId}`);
  },
});

export const bookTrip = workflow({
  name: 'book_trip',
  run: async (ctx: WorkflowContext, tripId: string): Promise<string[]> => {
    const saga = new Saga();
    try {
      // First say how to undo the step, then do it.
      saga.addCompensation(() => ctx.executeTask(cancelHotel, tripId));
      const hotel = await ctx.executeTask(bookHotel, tripId);

      saga.addCompensation(() => ctx.executeTask(cancelFlight, tripId));
      const flight = await ctx.executeTask(bookFlight, tripId);

      saga.commit();
      return [hotel, flight];
    } catch (error) {
      // A step failed for good. Cancel the flight and then the hotel.
      await saga.compensate();
      throw error;
    }
  },
});
// [end:saga]
