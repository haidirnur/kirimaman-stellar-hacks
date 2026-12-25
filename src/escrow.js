// KirimAman — trustless escrow for Indonesian UMKM / online sellers,
// built on Stellar claimable balances (testnet).
//
// How it works without a smart contract or a middleman:
//   1. Buyer locks payment into a claimable balance with TWO claimants:
//        - Seller: may claim BEFORE the deadline (goods delivered -> claim).
//        - Buyer:  may claim only AFTER the deadline (refund if seller
//                  never delivers / never claims).
//   2. Nobody — not even KirimAman — can move the funds outside those
//      two time-locked paths. The predicates are enforced by the
//      Stellar protocol itself.
//   3. The invoice (item, amount, deadline) is hashed into the
//      transaction memo so both sides can audit what was agreed.

import * as StellarSdk from "@stellar/stellar-sdk";
import { createHash } from "node:crypto";

export const HORIZON_URL = "https://horizon-testnet.stellar.org";
export const FRIENDBOT_URL = "https://friendbot.stellar.org";
export const NETWORK_PASSPHRASE = StellarSdk.Networks.TESTNET;
export const EXPLORER_TX = (hash) =>
  `https://stellar.expert/explorer/testnet/tx/${hash}`;

export const server = new StellarSdk.Horizon.Server(HORIZON_URL);

export function invoiceHash({ item, amountXlm, seller, deadlineEpoch }) {
  const canonical = `${item}|${amountXlm}|${seller}|${deadlineEpoch}`;
  return createHash("sha256").update(canonical).digest("hex").slice(0, 25);
}

export function validateEscrowInput({ item, amountXlm, seller, minutes }) {
  const errors = [];
  if (!item || String(item).trim().length < 3) errors.push("item too short");
  const amt = Number(amountXlm);
  if (!Number.isFinite(amt) || amt <= 0 || amt > 1000)
    errors.push("amountXlm must be > 0 and <= 1000 (testnet demo cap)");
  if (!StellarSdk.StrKey.isValidEd25519PublicKey(seller || ""))
    errors.push("seller is not a valid Stellar public key");
  const mins = Number(minutes);
  if (!Number.isFinite(mins) || mins < 1 || mins > 60 * 24 * 30)
    errors.push("minutes must be between 1 and 43200");
  return errors;
}

export async function fundWithFriendbot(publicKey) {
  const res = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(publicKey)}`);
  if (!res.ok) throw new Error(`Friendbot failed: HTTP ${res.status}`);
  return res.json();
}

async function submit(tx) {
  const result = await server.submitTransaction(tx);
  return { hash: result.hash, ledger: result.ledger, explorer: EXPLORER_TX(result.hash) };
}

/** Buyer locks `amountXlm` for `seller`, claimable by seller before
 *  deadline, refundable to buyer after deadline. Returns balance id. */
export async function createEscrow({ buyerSecret, seller, amountXlm, item, minutes }) {
  const errors = validateEscrowInput({ item, amountXlm, seller, minutes });
  if (errors.length) throw new Error(errors.join("; "));
  const buyer = StellarSdk.Keypair.fromSecret(buyerSecret);
  const deadlineEpoch = Math.floor(Date.now() / 1000) + Math.round(minutes * 60);
  const account = await server.loadAccount(buyer.publicKey());
  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(
      StellarSdk.Operation.createClaimableBalance({
        asset: StellarSdk.Asset.native(),
        amount: String(amountXlm),
        claimants: [
          new StellarSdk.Claimant(
            seller,
            StellarSdk.Claimant.predicateBeforeAbsoluteTime(String(deadlineEpoch))
          ),
          new StellarSdk.Claimant(
            buyer.publicKey(),
            StellarSdk.Claimant.predicateNot(
              StellarSdk.Claimant.predicateBeforeAbsoluteTime(String(deadlineEpoch))
            )
          ),
        ],
      })
    )
    .addMemo(
      StellarSdk.Memo.text(
        `KA:${invoiceHash({ item, amountXlm, seller, deadlineEpoch })}`
      )
    )
    .setTimeout(120)
    .build();
  tx.sign(buyer);
  const submitted = await submit(tx);
  // The claimable balance id is derived from the creating operation;
  // read it back from Horizon so callers get the canonical id.
  const balances = await server
    .claimableBalances()
    .claimant(seller)
    .limit(10)
    .order("desc")
    .call();
  const mine = balances.records.find(
    (b) => b.sponsor === buyer.publicKey() && Number(b.amount) === Number(amountXlm)
  );
  return {
    ...submitted,
    balanceId: mine ? mine.id : null,
    buyer: buyer.publicKey(),
    seller,
    amountXlm: String(amountXlm),
    item,
    deadlineEpoch,
    deadlineIso: new Date(deadlineEpoch * 1000).toISOString(),
  };
}

/** Claim an escrow. Works for the seller (before deadline) and for the
 *  buyer refund path (after deadline) — the protocol rejects the
 *  wrong party at the wrong time. */
export async function claimEscrow({ claimerSecret, balanceId }) {
  const claimer = StellarSdk.Keypair.fromSecret(claimerSecret);
  const account = await server.loadAccount(claimer.publicKey());
  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(StellarSdk.Operation.claimClaimableBalance({ balanceId }))
    .setTimeout(120)
    .build();
  tx.sign(claimer);
  const submitted = await submit(tx);
  return { ...submitted, claimer: claimer.publicKey(), balanceId };
}

export async function getBalance(publicKey) {
  const account = await server.loadAccount(publicKey);
  const native = account.balances.find((b) => b.asset_type === "native");
  return native ? native.balance : "0";
}
