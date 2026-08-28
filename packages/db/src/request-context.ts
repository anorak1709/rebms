import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContext {
  /** Correlates log lines and audit rows produced by one request. */
  requestId: string;
  /** The authenticated user, once the auth guard has resolved one. */
  actorId?: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

/**
 * Ambient per-request state.
 *
 * This exists so the audit extension can record *who* performed a write
 * without every service signature growing an actor parameter it would only
 * pass along. It is the one piece of hidden state in the codebase, and it is
 * confined to auditing on purpose.
 */
export const requestContext = {
  run<T>(context: RequestContext, callback: () => T): T {
    return storage.run(context, callback);
  },

  get(): RequestContext | undefined {
    return storage.getStore();
  },

  actorId(): string | undefined {
    return storage.getStore()?.actorId;
  },

  /** Called by the auth guard once the bearer token has been verified. */
  setActor(actorId: string): void {
    const store = storage.getStore();
    if (store) {
      store.actorId = actorId;
    }
  },
};
