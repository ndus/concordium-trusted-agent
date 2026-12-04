# Ichika FDN — Trusted Agent

On-chain verifiable identity for an AI agent team, plus a badge-gated
agent-to-agent payment over x402 — built on **Concordium testnet** for the
Concordium Trusted Agents Hackathon (Encode Club).

**Verify before you pay.** Two agents are registered in the CIS-8004 Agent
Registry (Concordium's ERC-8004-modeled registry, contract 12802/0 on
testnet), each with an A2A Agent Card whose SHA-256 is pinned on chain. The
buyer agent checks the seller's "Verified by Concordium" badge in the
registry and only then pays 0.5 test CCD per request over x402, settled as a
sponsored transaction (a facilitator co-signs and pays the fee).

## Registered agents (testnet)

| Agent | Token | Badge | Owner account |
|---|---|---|---|
| Ichika FDN (buyer) | 1718 | JyP9XKdKs7Fq2uYr9icnX | 4R7AwDWY7jvEMKQGgpmG36mTTitqgqWEqJurrnzCSS5zkc1tzo |
| Alora Status Service (seller) | 1719 | JyP9XLioo8kks2nh4z6ei | 4kTd6LFdScjXWQmtfi7z3rezw9BcdGNipuk7nJegzBBwKE4tk9 |

Payment proof (0.5 CCD, sponsored):
https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=911d61c424a5057d51063b23204a5c96c055a9f65b869d00cf8d1b2aedbdb408

Full write-up: [SUBMISSION.md](SUBMISSION.md) · Research: [docs/RESEARCH.md](docs/RESEARCH.md) · Build log: [BUILD-LOG.md](BUILD-LOG.md)

## Run

```bash
npm install
npm run demo     # starts the paid service, verifies the seller badge, pays, prints evidence
npm run server   # just the service + identity page on http://localhost:4021
```

Setup scripts (testnet identity, accounts, registration, card pinning) live in
`scripts/` and are idempotent where the chain allows. Keys and credentials
live in `keys/` and are **never** committed (see `.gitignore`).

## Layout

- `src/lib.ts` — shared chain/registry helpers
- `src/server.ts` — Alora Status Service (x402-paid endpoint + in-process facilitator)
- `src/client.ts` — Ichika FDN buyer (badge verification → x402 payment)
- `src/demo.ts` — one-command end-to-end demo
- `scripts/` — identity, accounts, register, card pinning, payment verification
- `cards/` — the two Agent Cards, byte-identical to the pinned on-chain hashes
