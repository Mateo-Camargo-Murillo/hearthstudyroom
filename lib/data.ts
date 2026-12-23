import { productionStoreReady, supabaseConfigured } from "@/lib/env";
import * as sqlRepo from "@/lib/repos/sql";
import * as supabaseRepo from "@/lib/repos/supabase";
import type { Goals, Preferences, StudySession, SubscriptionRecord, Task } from "@/lib/types";

function repo() {
  if (!productionStoreReady()) {
    throw new Error("production_store_unconfigured");
  }
  return supabaseConfigured() ? supabaseRepo : sqlRepo;
}

export const updateDisplayName = (userId: string, displayName: string) => repo().updateDisplayName(userId, displayName);
export const getPreferences = (userId: string) => repo().getPreferences(userId);
export const savePreferences = (userId: string, preferences: Preferences) => repo().savePreferences(userId, preferences);
export const listTasks = (userId: string) => repo().listTasks(userId);
export const countTasks = (userId: string) => repo().countTasks(userId);
export const createTask = (userId: string, input: { title: string; priority: Task["priority"]; dueOn: string | null; listName: string | null }) =>
  repo().createTask(userId, input);
export const updateTask = (userId: string, taskId: string, patch: Partial<Pick<Task, "title" | "completed" | "priority" | "dueOn" | "listName">>) =>
  repo().updateTask(userId, taskId, patch);
export const deleteTask = (userId: string, taskId: string) => repo().deleteTask(userId, taskId);
export const addSession = (userId: string, session: Omit<StudySession, "id"> & { id?: string }) => repo().addSession(userId, session);
export const listSessions = (userId: string, sinceIso: string) => repo().listSessions(userId, sinceIso);
export const countSessionsSince = (userId: string, sinceIso: string) => repo().countSessionsSince(userId, sinceIso);
export const getGoals = (userId: string) => repo().getGoals(userId);
export const saveGoals = (userId: string, goals: Goals) => repo().saveGoals(userId, goals);
export const getStripeCustomer = (userId: string) => repo().getStripeCustomer(userId);
export const findUserIdByCustomer = (customerId: string) => repo().findUserIdByCustomer(customerId);
export const saveStripeCustomer = (userId: string, customerId: string) => repo().saveStripeCustomer(userId, customerId);
export const getSubscription = (userId: string) => repo().getSubscription(userId);
export const saveSubscription = (userId: string, record: SubscriptionRecord) => repo().saveSubscription(userId, record);
export const setInvoiceStatusBySubscription = (stripeSubscriptionId: string, status: string) =>
  repo().setInvoiceStatusBySubscription(stripeSubscriptionId, status);
export const claimStripeEvent = (id: string, type: string) => repo().claimStripeEvent(id, type);
export const releaseStripeEvent = (id: string) => repo().releaseStripeEvent(id);
export const stripeEventProcessed = (id: string) => repo().stripeEventProcessed(id);
export const markStripeEventProcessed = (id: string, type: string) => repo().markStripeEventProcessed(id, type);
export const getNotebook = (userId: string) => repo().getNotebook(userId);
export const saveNotebookRecord = (userId: string, data: unknown) => repo().saveNotebookRecord(userId, data);
export const importNotebookRecord = (userId: string, data: unknown) => repo().importNotebookRecord(userId, data);
export const insertContact = (input: { name: string; email: string; message: string }) => repo().insertContact(input);
