import { AsyncLocalStorage } from "async_hooks";
import { sql } from "drizzle-orm";
import { db as rootDb } from "./db";

type Db = typeof rootDb;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const txStore = new AsyncLocalStorage<Tx>();

// A `db` that transparently runs on the current transaction when called inside
// inTransaction(), and on the pool otherwise. Storage code uses this so multi-step
// writes become atomic without threading a `tx` argument through every method.
export const txDb: Db = new Proxy({} as Db, {
  get(_target, prop) {
    const target = (txStore.getStore() ?? rootDb) as any;
    const value = target[prop];
    return typeof value === "function" ? value.bind(target) : value;
  },
});

// Runs fn in a database transaction. Nested calls join the outer transaction.
export async function inTransaction<T>(fn: () => Promise<T>): Promise<T> {
  if (txStore.getStore()) return fn();
  return rootDb.transaction((tx) => txStore.run(tx, fn));
}

// Serialises concurrent work on the same key until the current transaction ends.
// Must be called inside inTransaction().
export async function advisoryLock(key: string): Promise<void> {
  if (!txStore.getStore()) throw new Error("advisoryLock must be called inside inTransaction()");
  await txDb.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${key}))`);
}

// Postgres unique-violation check, for retrying number generation and the like.
export function isUniqueViolation(error: unknown): boolean {
  return (error as any)?.code === "23505" || (error as any)?.cause?.code === "23505";
}
