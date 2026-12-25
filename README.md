# KirimAman — Trustless Escrow for UMKM on Stellar

**KirimAman** ("send safely") is a trustless escrow for Indonesian
micro/small sellers (UMKM), pre-order sellers, and online shops — the
places where buyers still transfer money first and pray the goods arrive,
and sellers ship first and pray they get paid.

It runs entirely on **Stellar claimable balances**. No smart contract, no
custodian, no middleman who can run away with the money.

## How it works

1. **Buyer locks payment** into a claimable balance with two claimants:
   - **Seller** may claim **before** the deadline (goods delivered → claim).
   - **Buyer** may claim only **after** the deadline (automatic refund
     path if the seller never delivers or never claims).
2. The time predicates are enforced by the Stellar protocol itself.
   Nobody — not even KirimAman — can move the funds outside those two paths.
   We proved both rejections on testnet: an early buyer refund and a late
   seller claim both fail with `op_cannot_claim`.
3. The invoice (item, amount, seller, deadline) is hashed into the
   transaction memo (`KA:<hash>`) so both sides can audit what was agreed.

## Run it (Stellar testnet, free, no real funds)

Requires Node.js 18+.

```bash
npm install
npm test        # unit tests (validation + invoice hash)
npm run demo    # end-to-end on testnet: lock -> early-refund rejected -> seller claims
npm start       # web UI at http://localhost:8787
```

`npm run demo` creates fresh testnet accounts, funds them with Friendbot,
and prints every transaction hash with a stellar.expert testnet link.
No API keys, no secrets, no environment variables needed.

## Testnet proof (Stellar Hacks: Full Orbit submission)

Happy path — lock 25 XLM, early refund rejected, seller claims:

- Buyer `GAHUECGQ2TRN7X34BXFE5JBWOKJCVX3FX4XZUXRV3O7FWJS3E5X3SIP5`
- Seller `GDO57U55VF524C2PAPXW4S4I7NVGKUHSFM3FAFT6X5GFOKRWSL4AQOXF`
- Create escrow tx:
  [`dbb60705fd3645f6618ddb3a867d526a05449baaa82e05a294c40c5a3c3f6759`](https://stellar.expert/explorer/testnet/tx/dbb60705fd3645f6618ddb3a867d526a05449baaa82e05a294c40c5a3c3f6759)
- Early buyer refund: rejected by protocol (`op_cannot_claim`)
- Seller claim tx:
  [`0cedd5a21b93995846f61e5563ba13c82a395f04b8dec81ec30baf7b0655ea73`](https://stellar.expert/explorer/testnet/tx/0cedd5a21b93995846f61e5563ba13c82a395f04b8dec81ec30baf7b0655ea73)

Refund path — seller ghosts, deadline passes, buyer reclaims:

- Create escrow tx:
  [`259919b62d214b50362d2aef1c62512c241693d3dd774b6411e4ee984c2c4472`](https://stellar.expert/explorer/testnet/tx/259919b62d214b50362d2aef1c62512c241693d3dd774b6411e4ee984c2c4472)
- Late seller claim: rejected by protocol (`op_cannot_claim`)
- Buyer refund tx:
  [`97f9a3685009147c476f02b5d32198d2812f909c8c4f54ac2a44128e54870917`](https://stellar.expert/explorer/testnet/tx/97f9a3685009147c476f02b5d32198d2812f909c8c4f54ac2a44128e54870917)

## Project layout

```
src/escrow.js   core: validation, invoice hash, create/claim escrow
src/demo.js     one-command end-to-end testnet demo for judges
src/server.js   zero-dependency web demo server (testnet sessions)
public/         single-page UI
test/           node:test unit tests
```

## Honest limitations

- Testnet demo: accounts are ephemeral Friendbot accounts; a production
  version needs wallet integration (e.g. Freighter) so users sign with
  their own keys, plus an IDR stablecoin asset instead of XLM.
- The deadline is the only dispute mechanism: if goods arrive damaged,
  buyer and seller must still agree off-chain before the seller claims.
  A 2-of-3 multisig arbiter variant is the natural next step.
- Amounts are capped at 1,000 XLM in this demo build.

## License

MIT
