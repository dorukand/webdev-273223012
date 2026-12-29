import {
  withTransaction,
  getUpcomingEvents,
  getEventByIdForUpdate,
  getUserById,
  getRegistrationCount,
  getRegistrationByUserAndEvent,
  insertRegistration,
  getRegistrationById,
  deleteRegistration,
  getMyRegistrations,
  insertEvent
} from '../data/events.js';
import { generateEventDescription } from './modelClient.js';

export async function listUpcomingEvents(userId) {
  const events = await getUpcomingEvents(userId);
  return events;
}

export async function suggestEventDescription(inputData, customClient, userRole) {
  if (userRole !== 'organizer') {
    const error = new Error('Only organizers can suggest event descriptions');
    error.code = 'FORBIDDEN_ROLE';
    throw error;
  }

  return await generateEventDescription(inputData, customClient);
}

export function validateSuggestionInput(inputData, userRole) {
  if (userRole !== 'organizer') {
    const error = new Error('Only organizers can suggest event descriptions');
    error.code = 'FORBIDDEN_ROLE';
    throw error;
  }

  const { title, location, notes } = inputData || {};

  if (
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 150 ||
    typeof location !== 'string' ||
    !location.trim() ||
    location.length > 150 ||
    (notes !== undefined &&
      (typeof notes !== 'string' || notes.length > 500))
  ) {
    const error = new Error('Invalid title, location or notes');
    error.code = 'INVALID_INPUT';
    throw error;
  }
}

export async function registerForEvent(userId, eventId) {
  return withTransaction(async (client) => {
    const user = await getUserById(client, userId);
    if (!user) {
      const err = new Error('User not found');
      err.code = 'USER_NOT_FOUND';
      throw err;
    }
    if (user.role !== 'student') {
      const err = new Error('Only students can register for events');
      err.code = 'FORBIDDEN_ROLE';
      throw err;
    }

    const event = await getEventByIdForUpdate(client, eventId);
    if (!event) {
      const err = new Error('Event not found');
      err.code = 'EVENT_NOT_FOUND';
      throw err;
    }

    const existingReg = await getRegistrationByUserAndEvent(client, userId, eventId);
    if (existingReg) {
      const err = new Error('Already registered for this event');
      err.code = 'ALREADY_REGISTERED';
      throw err;
    }

    const regCount = await getRegistrationCount(client, eventId);
    if (regCount >= event.capacity) {
      const err = new Error('Event is full');
      err.code = 'EVENT_FULL';
      throw err;
    }

    return await insertRegistration(client, userId, eventId);
  });
}

export async function cancelRegistration(userId, registrationId) {
  return withTransaction(async (client) => {
    const user = await getUserById(client, userId);
    if (!user) {
      const err = new Error('User not found');
      err.code = 'USER_NOT_FOUND';
      throw err;
    }
    if (user.role !== 'student') {
      const err = new Error('Only students can cancel registrations');
      err.code = 'FORBIDDEN_ROLE';
      throw err;
    }

    const registration = await getRegistrationById(client, registrationId);
    if (!registration) {
      const err = new Error('Registration not found');
      err.code = 'REGISTRATION_NOT_FOUND';
      throw err;
    }

    if (registration.user_id !== userId) {
      const err = new Error('Unauthorized cancellation: cannot cancel another student\'s registration');
      err.code = 'UNAUTHORIZED_CANCELLATION';
      throw err;
    }

    await deleteRegistration(client, registrationId);
  });
}
export async function listMyRegistrations(userId) {
  return withTransaction(async (client) => {
    const user = await getUserById(client, userId);

    if (!user) {
      const err = new Error('User not found');
      err.code = 'USER_NOT_FOUND';
      throw err;
    }

    if (user.role !== 'student') {
      const err = new Error('Only students can view their registrations');
      err.code = 'FORBIDDEN_ROLE';
      throw err;
    }

    return await getMyRegistrations(client, userId);
  });
}
export async function createEvent(userId, event) {
  return withTransaction(async (client) => {
    const user = await getUserById(client, userId);

    if (!user || user.role !== 'organizer') {
      const err = new Error('Only organizers can create events');
      err.code = 'FORBIDDEN_ROLE';
      throw err;
    }

    if (
      typeof event.title !== 'string' ||
      !event.title.trim() ||
      event.title.length > 150 ||
      typeof event.location !== 'string' ||
      !event.location.trim() ||
      event.location.length > 150 ||
      typeof event.description !== 'string' ||
      event.description.length > 2000 ||
      typeof event.date !== 'string' ||
      !Number.isFinite(Date.parse(event.date)) ||
      Date.parse(event.date) <= Date.now() ||
      !Number.isInteger(event.capacity) ||
      event.capacity < 1 ||
      event.capacity > 2147483647
    ) {
      const err = new Error('Invalid event details');
      err.code = 'INVALID_EVENT';
      throw err;
    }

    return await insertEvent(client, userId, event);
  });
}