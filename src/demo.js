// End-to-end demo on Stellar TESTNET (no real funds).
//   npm run demo
// Creates fresh buyer+seller testnet accounts (Friendbot), locks an
// escrow, proves the buyer cannot refund early, then the seller claims.
// Prints every transaction hash for judges to verify.
import * as StellarSdk from "@stellar/stellar-sdk";
import {
  fundWithFriendbot, createEscrow, claimEscrow, getBalance,
} from "./escrow.js";

const buyer = StellarSdk.Keypair.random();
const seller = StellarSdk.Keypair.random();
console.log("Buyer :", buyer.publicKey());
console.log("Seller:", seller.publicKey());
console.log("Funding both via Friendbot (testnet only)...");
await fundWithFriendbot(buyer.publicKey());
await fundWithFriendbot(seller.publicKey());
console.log("Seller balance before:", await getBalance(seller.publicKey()), "XLM");

console.log("\n[1] Buyer locks 25 XLM escrow for 'Kopi arabika Gayo 1kg' (30 min window)...");
const escrow = await createEscrow({
  buyerSecret: buyer.secret(), seller: seller.publicKey(),
  amountXlm: "25", item: "Kopi arabika Gayo 1kg", minutes: 30,
});
console.log("    tx:", escrow.hash);
console.log("    explorer:", escrow.explorer);
console.log("    balanceId:", escrow.balanceId);
console.log("    deadline:", escrow.deadlineIso);

console.log("\n[2] Buyer tries to refund BEFORE deadline (must be rejected)...");
try {
  await claimEscrow({ claimerSecret: buyer.secret(), balanceId: escrow.balanceId });
  console.log("    UNEXPECTED: early refund succeeded!");
  process.exitCode = 1;
} catch (e) {
  const codes = e?.response?.data?.extras?.result_codes;
  console.log("    Rejected by protocol as expected:", JSON.stringify(codes || e.message));
}

console.log("\n[3] Goods delivered -> seller claims...");
const claim = await claimEscrow({ claimerSecret: seller.secret(), balanceId: escrow.balanceId });
console.log("    tx:", claim.hash);
console.log("    explorer:", claim.explorer);
console.log("Seller balance after:", await getBalance(seller.publicKey()), "XLM");
console.log("\nDemo complete. All transactions are on Stellar testnet.");
