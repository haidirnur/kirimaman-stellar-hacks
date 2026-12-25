// KirimAman web demo server (testnet). Zero-dependency HTTP server.
//   npm start   ->  http://localhost:8787
// Demo accounts are generated per session and funded by Friendbot;
// secrets never leave this process and hold testnet XLM only.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import * as StellarSdk from "@stellar/stellar-sdk";
import { fundWithFriendbot, createEscrow, claimEscrow, getBalance } from "./escrow.js";

const sessions = new Map();

async function json(res, code, obj) {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(obj));
}
async function body(req) {
  let s = "";
  for await (const chunk of req) s += chunk;
  return s ? JSON.parse(s) : {};
}

const server = createServer(async (req, res) => {
  try {
    if (req.url === "/" ) {
      const html = await readFile(new URL("../public/index.html", import.meta.url));
      res.writeHead(200, { "content-type": "text/html" });
      return res.end(html);
    }
    if (req.url === "/api/session" && req.method === "POST") {
      const buyer = StellarSdk.Keypair.random();
      const seller = StellarSdk.Keypair.random();
      await fundWithFriendbot(buyer.publicKey());
      await fundWithFriendbot(seller.publicKey());
      const id = Math.random().toString(36).slice(2);
      sessions.set(id, { buyer, seller, escrow: null });
      return json(res, 200, { session: id, buyer: buyer.publicKey(), seller: seller.publicKey(),
        buyerBalance: await getBalance(buyer.publicKey()),
        sellerBalance: await getBalance(seller.publicKey()) });
    }
    if (req.url === "/api/escrow" && req.method === "POST") {
      const { session, item, amountXlm, minutes } = await body(req);
      const s = sessions.get(session);
      if (!s) return json(res, 400, { error: "unknown session" });
      s.escrow = await createEscrow({ buyerSecret: s.buyer.secret(),
        seller: s.seller.publicKey(), amountXlm, item, minutes });
      return json(res, 200, s.escrow);
    }
    if (req.url === "/api/claim" && req.method === "POST") {
      const { session, who } = await body(req);
      const s = sessions.get(session);
      if (!s?.escrow) return json(res, 400, { error: "no escrow in session" });
      const kp = who === "buyer" ? s.buyer : s.seller;
      try {
        const claim = await claimEscrow({ claimerSecret: kp.secret(), balanceId: s.escrow.balanceId });
        return json(res, 200, { ...claim,
          sellerBalance: await getBalance(s.seller.publicKey()),
          buyerBalance: await getBalance(s.buyer.publicKey()) });
      } catch (e) {
        const codes = e?.response?.data?.extras?.result_codes;
        return json(res, 422, { error: "rejected by Stellar protocol", codes: codes || e.message });
      }
    }
    json(res, 404, { error: "not found" });
  } catch (e) {
    json(res, 500, { error: e.message });
  }
});
server.listen(8787, () => console.log("KirimAman testnet demo: http://localhost:8787"));
