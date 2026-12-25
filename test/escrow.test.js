import { test } from "node:test";
import assert from "node:assert";
import * as StellarSdk from "@stellar/stellar-sdk";
import { validateEscrowInput, invoiceHash } from "../src/escrow.js";

const seller = StellarSdk.Keypair.random().publicKey();

test("valid input passes", () => {
  assert.deepEqual(
    validateEscrowInput({ item: "Kopi Gayo 1kg", amountXlm: "25", seller, minutes: 30 }),
    []
  );
});
test("rejects bad amount, seller, window, item", () => {
  assert.ok(validateEscrowInput({ item: "x", amountXlm: "-1", seller: "nope", minutes: 0 }).length >= 4);
  assert.ok(validateEscrowInput({ item: "Kopi", amountXlm: "99999", seller, minutes: 30 }).length >= 1);
});
test("invoice hash is deterministic and fits memo", () => {
  const a = invoiceHash({ item: "Kopi", amountXlm: "25", seller, deadlineEpoch: 123 });
  const b = invoiceHash({ item: "Kopi", amountXlm: "25", seller, deadlineEpoch: 123 });
  assert.equal(a, b);
  assert.ok(`KA:${a}`.length <= 28);
  assert.notEqual(a, invoiceHash({ item: "Teh", amountXlm: "25", seller, deadlineEpoch: 123 }));
});
