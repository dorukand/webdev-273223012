import { getUpcomingEvents } from '../data/events.js';

export async function listUpcomingEvents() {
  const events = await getUpcomingEvents();
  return events;
}
