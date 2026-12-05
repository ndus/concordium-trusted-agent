# Build Log — Ichika FDN — Trusted Agent (Concordium Trusted Agents Hackathon)

Deadline: **9 Dec 2026, 23:59 UTC** (10 Dec 06:59 WIB). Network: **Concordium TESTNET only**.

## Status summary

| Phase | Status |
|---|---|
| 1. Research | ✅ done 2026-12-04 — see docs/RESEARCH.md |
| 2. Testnet identity + accounts | ✅ done 2026-12-04 |
| 3a. Agent registration (CIS-8004) | ✅ done 2026-12-04 — both agents, cards verified |
| 3b. x402 agent-to-agent payment | ✅ done 2026-12-04 — live sponsored settlement |
| 3c. Demo (CLI + web page) | ✅ done 2026-12-04 — `npm run demo`, page at `/` |
| 4. Evidence + SUBMISSION.md | ✅ done 2026-12-04 |
| 5. Local git repo | ✅ done 2026-12-04 |
| 6. GitHub push | ✅ done 2026-12-05 — https://github.com/ndus/concordium-trusted-agent (public) |
| 7. Demo video (≤ 3 min) | ✅ done 2026-12-05 — `concordium-demo.mp4`, 107 s (in ~/workspace/your_files/) |
| 8. Agent Card re-pin (canonical repo URLs) | ✅ done 2026-12-05 — both cards re-pinned + verified |

## Key facts

- CIS-8004 registry (testnet): contract **12802 / 0**; CIS-8: **12801 / 0**.
- Hosted Agent Registry MCP: https://agent-registry-mcp.concordium.com/mcp
- Testnet node: grpc.testnet.concordium.com:20000 (TLS)
- x402 network id: `ccd:4221332d34e1694168c2a0c0b3fd0f27` (testnet), asset CCD.
- Faucet: `PUT https://wallet-proxy.testnet.concordium.com/v0/testnetGTUDrop/<address>` (one drop per account).

## Accounts (testnet)

| Role | Address | Credential | Funded |
|---|---|---|---|
| agent (Ichika FDN owner + x402 buyer) | 4R7AwDWY7jvEMKQGgpmG36mTTitqgqWEqJurrnzCSS5zkc1tzo | cred 0 | 20,000 CCD ✅ |
| service (Alora Status Service, x402 seller / payTo) | 4kTd6LFdScjXWQmtfi7z3rezw9BcdGNipuk7nJegzBBwKE4tk9 | cred 1 | 20,000 CCD ✅ |
| sponsor (x402 facilitator fee payer) | 4jEh4mg91YsM7dbJcxuyo1Dsh9Tgbw6BTqiWXjfhVWz85DEYYi | cred 2 | 20,000 CCD ✅ |

Identity: fresh testnet identity from testnet IdP 0 (programmatic issuance);
seed + identity object + account keys in `keys/` (mode 600, git-ignored).

## Agents registered

| Agent | Token ID | Badge (token address) | Register tx | Card pinned tx | Verified |
|---|---|---|---|---|---|
| Ichika FDN | 1718 | JyP9XKdKs7Fq2uYr9icnX | 9579588f003219d6482f0115595c3c5fbcee12fc4087a9c070d0f764b75b2320 | b3f89cf201d9b2bcff8a1b9923af4b3103e210fbef5fa27578b365ee063570e3 | ✅ check-badge Active, 0 issues; verify_agent_card match |
| Alora Status Service | 1719 | JyP9XLioo8kks2nh4z6ei | 19974704928b323f2067f798a0f4691ebcc8471912767457c53cbaf72ad8c368 | 78bdf4432fe950d68add95b4ee8edd441036796b5e5a74886a8799d87f433c07 | ✅ check-badge Active, 0 issues; verify_agent_card match |

Agent Cards (byte-exact, SHA-256 pinned on chain):
- Ichika FDN → https://pomf2.lain.la/f/eq8yzm0r.json (sha256 227ae582fc368dff19d9e6faaa960c54fa3c3f1eff323b4971f8a3b45eee9b47), local copy cards/ichika-fdn.json
- Alora Status Service → https://pomf2.lain.la/f/71o2s61v.json (sha256 ace1e1ad7ce5ca76aa48fdf4311309160c90f01501d10302ce55c2f839a68bf0), local copy cards/alora-status-service.json
- ✅ Re-pinned 2026-12-05 to the canonical repo URLs (`npx tsx scripts/card.ts --repin`):
  - Ichika FDN → https://raw.githubusercontent.com/ndus/concordium-trusted-agent/main/cards/ichika-fdn.json — re-pin tx `2a26440059468ec60bc791828be110059dc6e13fad978040aa91066a107813c3`
  - Alora Status Service → https://raw.githubusercontent.com/ndus/concordium-trusted-agent/main/cards/alora-status-service.json — re-pin tx `c9ec9d0b2e8e89757371962fee9dfeaf539358802b7022455296f2e364cc211f`
  - Verified after re-pin: check-badge `badge_valid: true`, status Active, 0 issues, hash matches on-chain for both; `verify_agent_card` match = true for both. (A `main` branch was pushed from `master` so the cards' canonical `/main/` URLs resolve byte-exact.)

## x402 payment evidence

| Item | Value |
|---|---|
| Paid endpoint | `GET /v1/fleet-report` (Alora Status Service, local Express) |
| Price | 0.5 CCD (500000 µCCD), x402 exact scheme, network `ccd:4221332d34e1694168c2a0c0b3fd0f27` |
| Payment tx hash | 911d61c424a5057d51063b23204a5c96c055a9f65b869d00cf8d1b2aedbdb408 |
| Explorer link | https://testnet.ccdscan.io/?dcount=1&dentity=transaction&dhash=911d61c424a5057d51063b23204a5c96c055a9f65b869d00cf8d1b2aedbdb408 |
| On-chain proof | transfer 0.5 CCD buyer 4R7AwD…1tzo → seller 4kTd6L…E4tk9; sponsored tx — sponsor 4jEh4m…EYYi paid the 5.289154 CCD fee; buyer fee cost 0; status finalized. Re-check any time: `npx tsx scripts/verify-payment.ts` |
| Buyer safety | x402 spend controls: only asset CCD on the testnet network, capped at 500000 µCCD per payment |
| Balances after | buyer 19,966.29911 CCD · seller 19,967.29911 CCD · sponsor 19,994.710846 CCD (register+pin ≈ 33.2 CCD per agent included) |

## Pending user steps

- [x] Demo video (≤ 3 min) — done 2026-12-05: `concordium-demo.mp4` (107 s, 1280×720; slides + real live-run terminal output incl. a fresh sponsored x402 settlement, tx b61c3d67…f015)
- [ ] Discord connect on Encode/Concordium — user account step
- [x] GitHub push of this repo — done 2026-12-05 (user approved "gas"): https://github.com/ndus/concordium-trusted-agent — pre-push secret scan clean: `keys/` git-ignored, no secret values in any tracked file
- [x] Agent Card re-pin to canonical repo URLs — done 2026-12-05 (user approved "gas"): Ichika FDN tx `2a264400…13c3`, Alora tx `c9ec9d0b…11f`; both verified (badge Active, hash match)
- [ ] Final submission on Encode project page — user account step

## Log

- 2026-12-04 07:57 WIB — Build started (user: GAS). Workspace created, deps installed
  (@concordium/web-sdk 12.1.0, @x402/* 2.33.0, express, tsx).
- 2026-12-04 — Research completed from official docs + live MCP `contract_info` call.
  Findings in docs/RESEARCH.md. Note: on Concordium the registry standard is CIS-8004
  (the ERC-8004-modeled native standard) — used as the "Agent Registry (ERC-8004)"
  component the hackathon requires.
- 2026-12-04 — Identity issued programmatically via testnet IdP 0; 3 accounts deployed
  (credentials 0/1/2) and faucet-funded 20,000 CCD each.
- 2026-12-04 — Both agents registered in CIS-8004 (tokens 1718/1719); Agent Cards built
  via the registry MCP, hosted byte-exact (pomf2.lain.la — catbox/0x0.st/paste.rs all
  failed from this VM for diagnosed network reasons), pinned on chain, and verified
  (hash match + badge Active for both).
- 2026-12-04 — x402 live run: `npm run demo` — buyer verified the seller's badge, paid
  0.5 CCD via a sponsored transaction settled by the in-process facilitator, received
  the fleet report. First attempt stopped at the x402 client's spend controls
  (non-default asset CCD not yet allowed); fixed by allowing CCD on the testnet
  network with a 0.5 CCD per-payment cap — a deliberate safety feature, kept on.
  The public x402.org facilitator has no Concordium support, hence the local
  facilitator with our sponsor account.
- 2026-12-05 — User approved ("gas") the remaining agent-side submission steps.
  Secret scan of all tracked files (no secret values; code only reads `keys/`,
  which is git-ignored), repo created public at
  https://github.com/ndus/concordium-trusted-agent and pushed. Demo video
  produced: `concordium-demo.mp4` (107 s) — slides + terminal frames from a
  fresh live `npm run demo` run on 2026-12-05 that settled a new sponsored
  x402 payment (tx b61c3d679371c026b739869f6aa494d7ec2b66f5563b8a02999ff11b5851f015).
  Remaining: Discord connect + final Encode submission (user account steps).
- 2026-12-05 — Agent Cards re-pinned to canonical GitHub repo URLs (user approved
  "gas"). A `main` branch was first pushed from `master` because the cards'
  canonical URLs reference `/main/` (repo was pushed with `master` only); raw
  URLs verified byte-exact (SHA-256 matches the pinned hashes). Re-pin txs:
  Ichika FDN `2a26440059468ec60bc791828be110059dc6e13fad978040aa91066a107813c3`,
  Alora Status Service `c9ec9d0b2e8e89757371962fee9dfeaf539358802b7022455296f2e364cc211f`.
  Post-re-pin verification: check-badge badge_valid + Active + 0 issues and
  verify_agent_card match for both agents.
