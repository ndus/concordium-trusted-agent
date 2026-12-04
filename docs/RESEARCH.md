# Research — Concordium Trusted Agents (official sources only)

Date: 2026-12-04. All facts below are from Concordium official docs, the official
x402 repository packages, or live calls against Concordium's hosted services.

## 1. Hackathon requirements (Encode Club)

Source: https://www.encodeclub.com/programmes/concordium-trusted-agents-hackathon

- Project must run on **Concordium testnet**. Test CCD is free from the faucet.
- Must make meaningful use of **at least one** Concordium component:
  Concordium ID / Verify and Access, the **Agent Registry + Verified by
  Concordium badge**, **x402 payments**, Protocol-Level Tokens, sponsored
  transactions, or the Agent Registry MCP server.
- Final submission (from the project page) by **Wed 9 Dec 2026, 23:59 UTC**:
  - description of what was built, how it works, which components it uses
  - a **public code repository**
  - a **demo video of up to 3 minutes**
  - a **CCDExplorer link** showing the agent, contract or transactions
  - a **path to production** (what it takes to go live on mainnet)
- Judging: depth of integration with Concordium identity / Agent Registry /
  agent payments; credible path to production; working end-to-end demo;
  usefulness. Transaction counts explicitly do **not** matter.

## 2. Agent Registry (CIS-8004, Concordium's ERC-8004 analog)

Sources:
- https://docs.concordium.com/en/mainnet/how-to/integrations/agent-registry.html
- https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/mcp-service.html

- Each agent is a **CIS-2 NFT** minted by the **CIS-8004** contract. The NFT
  carries an `agent_uri` pointing to a hosted **Agent Card** (A2A-compatible
  JSON: name, description, skills, provider, services, plus a Concordium
  extension block) and a `metadata_hash` = SHA-256 of the card's exact bytes.
  Anyone can re-fetch the card and verify the hash — that is the trust anchor.
- **Testnet contract addresses** (live from the hosted MCP `contract_info` tool):
  - CIS-8004 Agent Registry: **index 12802, subindex 0**
    (module ref `0e57473715d1c2a364fa626b8783688db32b7fac9d0e2fc97043da91e1a7d3eb`)
  - CIS-8 External Key Registry: **index 12801, subindex 0**
  - Explorer base: https://testnet.ccdscan.io
- **Hosted MCP service**: `https://agent-registry-mcp.concordium.com/mcp`
  (JSON-RPC 2.0, stateless, holds no keys). Builder tools (`build_agent_card`,
  `build_register`, `build_set_agent_uri`, `build_set_agent_wallet`, …) return
  sign-ready payloads `{ hex, schema_json }` / contract coordinates that the
  owner's wallet signs and submits. Read/verify tools: `agents_by_owner`,
  `verify_agent_card`, `check_badge`, `get_agent_wallet`, `is_active`, …
  REST twins exist, e.g. `GET /v1/check-badge/{badge}`,
  `GET /v1/verify-agent-card/{badge}`.
- Registration flow (native agent):
  1. `build_agent_card` → card JSON + SHA-256 hash (needs the `token_id`, so
     registration happens first, then the card is pinned).
  2. `build_register` (sender = owner account) → sign + submit → agent NFT
     minted, `token_id` assigned. The agent's **badge** is the Base58Check
     CIS-2 token address of (contract, token_id).
  3. Host the card at a public URL serving the **exact bytes**.
  4. `build_set_agent_uri` → sign + submit → pins `agent_uri` + `metadata_hash`.
  5. `verify_agent_card` / `check_badge` → confirms card hash matches chain.
- Optional: CIS-8 links an Ethereum (or Solana/Cosmos/Fetch) key to the
  Concordium account with an on-chain proof; `build_register` can then carry a
  `Cis8` external reference so the agent resolves from both ecosystems.
- "Verified by Concordium" badge: the registry entry + badge block
  (`get_badge_json`) that is embedded in the Agent Card; `check_badge`
  validates the on-chain record, the card hash, and the badge block. The badge
  proves an identity-backed, accountable owner stands behind the agent without
  revealing who they are.

## 3. Testnet accounts + faucet

Sources: Concordium docs "Onboard as an exchange" (testnet section),
`@x402/concordium` README, live API calls.

- Testnet identities are issued **without verification** by the testnet
  identity provider (ipIdentity 0). The issuance flow is fully programmatic:
  build an identity request with `createIdentityRequestWithKeys` (web-sdk),
  submit it to the IdP's `issuanceStart` URL (from
  `https://wallet-proxy.testnet.concordium.com/v2/ip_info`), complete the
  test-IdP form (placeholder attributes), poll the returned `code_uri` until
  the identity object is issued.
- Accounts are created by deploying credentials from the identity
  (`createCredentialPayload` + `sendCredentialDeploymentTransaction` via the
  Node/web SDK against `grpc.testnet.concordium.com:20000`, TLS). One identity
  can hold many credentials → many accounts (we use cred 0/1/2).
- **Faucet**: `curl -X PUT https://wallet-proxy.testnet.concordium.com/v0/testnetGTUDrop/<ACCOUNT_ADDRESS>`
  — one test-CCD drop per account (must be requested before the account has
  other incoming transactions, per the official guide).

## 4. x402 on Concordium

Sources: `@x402/concordium` package README (official x402 repo, merged
2026-06-26), `@x402/core` / `@x402/express` / `@x402/fetch` v2.33.0,
Concordium Medium post "Concordium Joins the x402 Foundation".

- Packages: `@x402/concordium` (client / server / facilitator schemes),
  `@x402/core`, `@x402/express` (paywall middleware), `@x402/fetch`
  (paying fetch client).
- Network (CAIP-2): testnet = `ccd:4221332d34e1694168c2a0c0b3fd0f27`,
  mainnet = `ccd:9dd9ca4d19e9393877d2c44b70f89acb`. Asset: native **CCD**
  (6 decimals) or PLTs (e.g. USDR).
- Scheme: `exact`, built on **sponsored transactions (V1)**:
  1. Client GETs a paid URL → server replies **402** with
     `PAYMENT-REQUIRED` (requirements include `extra.feePayer` = facilitator).
  2. Client builds a transfer naming the facilitator as **sponsor**, signs as
     sender only (sponsor slot empty), retries with `PAYMENT-SIGNATURE`.
  3. Facilitator verifies the payload (9 security rules), co-signs as sponsor
     (pays the network fee — the payer needs no CCD for gas beyond the amount),
     submits via gRPC and waits for finalization (~10 s).
  4. Server returns the resource + `PAYMENT-RESPONSE` receipt with the tx hash.
- Facilitator options: run one in-process (`ExactConcordiumScheme` from
  `@x402/concordium/exact/facilitator` + `toConcordiumFacilitatorSigner` with a
  funded sponsor account) — this is what we do, so the whole loop is
  self-contained on testnet. (The public `x402.org/facilitator` does **not**
  list Concordium among its supported networks, so a self-hosted facilitator
  is the correct route for Concordium testnet.)
- Client signer: `ExactConcordiumScheme` from `@x402/concordium/exact/client`
  with `{ accountAddress, signer: buildBasicAccountSigner(ed25519Key) }`.

## 5. Design decisions / adaptations

- The task brief says "ERC-8004 Agent Registry on Concordium". On Concordium
  the registry standard is **CIS-8004** — Concordium's native, ERC-8004-modeled
  standard (the Agent Card format and badge are ERC-8004-compatible). We use
  CIS-8004 on testnet, which is exactly the component the hackathon lists.
- Two agents are registered: **Ichika FDN** (buyer/team identity) and the
  **Alora Status Service** (seller), so the x402 payment is genuinely
  agent-to-agent, and the buyer verifies the seller's badge in the registry
  before paying.
- The Agent Card must be hosted at a public URL with byte-exact content.
  Until the GitHub repo is public (a user-approved step), cards are hosted on
  a neutral public file host; the `agent_uri` can be re-pinned to the repo URL
  later with one `setAgentURI` transaction.
