import { test } from "node:test";
import assert from "node:assert/strict";
import {
  currentCompanyId,
  maybeCompanyId,
  runWithCompany,
  withoutCompany,
  NoCompanyContextError,
} from "../server/companyContext";
import { insertCompanySchema, updateCompanySchema } from "../shared/schema";

test("currentCompanyId throws outside a company context", () => {
  assert.throws(() => currentCompanyId(), NoCompanyContextError);
  assert.equal(maybeCompanyId(), undefined);
});

test("runWithCompany scopes the company across awaits", async () => {
  const seen = await runWithCompany(7, async () => {
    await new Promise(resolve => setTimeout(resolve, 1));
    return currentCompanyId();
  });
  assert.equal(seen, 7);
  assert.equal(maybeCompanyId(), undefined);
});

test("concurrent contexts don't leak into each other", async () => {
  const results = await Promise.all([1, 2, 3].map(id =>
    runWithCompany(id, async () => {
      await new Promise(resolve => setTimeout(resolve, 5 - id));
      return currentCompanyId();
    })
  ));
  assert.deepEqual(results, [1, 2, 3]);
});

test("withoutCompany strips a client-supplied companyId", () => {
  assert.deepEqual(withoutCompany({ name: "A", companyId: 2 } as any), { name: "A" });
  assert.deepEqual(withoutCompany({ name: "B" }), { name: "B" });
});

test("company code is upper-cased and validated", () => {
  const ok = insertCompanySchema.parse({ name: "Acme Ltd", code: "acme", procurementEmail: "Buy@Acme.com" });
  assert.equal(ok.code, "ACME");
  assert.equal(ok.procurementEmail, "buy@acme.com");
  assert.equal(ok.accountsEmail, null);
  assert.equal(insertCompanySchema.safeParse({ name: "Acme Ltd", code: "AC-ME", procurementEmail: "a@b.com" }).success, false);
  assert.equal(insertCompanySchema.safeParse({ name: "Acme Ltd", code: "ACME" }).success, false);
});

test("company code can't be changed after creation", () => {
  const parsed = updateCompanySchema.parse({ name: "Renamed Ltd", code: "NEW" } as any);
  assert.equal("code" in parsed, false);
});
