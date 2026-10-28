import { AsyncLocalStorage } from "async_hooks";

// The company every storage call in the current request (or background job) acts on.
// Set once per request by companyContextMiddleware; background jobs use runWithCompany.
const companyStore = new AsyncLocalStorage<{ companyId: number }>();

export class NoCompanyContextError extends Error {
  constructor() {
    super("No company selected for this operation");
    this.name = "NoCompanyContextError";
  }
}

export function runWithCompany<T>(companyId: number, fn: () => T): T {
  return companyStore.run({ companyId }, fn);
}

// The active company id. Throws when called outside a company context, so a
// query that forgot its scope fails loudly instead of reading every company's data.
export function currentCompanyId(): number {
  const ctx = companyStore.getStore();
  if (!ctx) throw new NoCompanyContextError();
  return ctx.companyId;
}

// For records that may legitimately be written without a company (e.g. login logs).
export function maybeCompanyId(): number | undefined {
  return companyStore.getStore()?.companyId;
}

// Drop any client-supplied companyId so an update can never move a record to another company.
export function withoutCompany<T extends object>(data: T): T {
  if (data && "companyId" in data) {
    const { companyId: _ignored, ...rest } = data as any;
    return rest as T;
  }
  return data;
}
