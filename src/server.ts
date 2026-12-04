// Alora Status Service — an x402-paid agent service on Concordium testnet.
//
//   GET /                 demo page: both agents' registry identity + verification state
//   GET /api/status       the same identity data as JSON (live from the registry)
//   GET /v1/fleet-report  PAID endpoint (0.5 test CCD via x402, exact scheme)
//
// Settlement runs through an in-process x402 facilitator whose sponsor account
// co-signs each payment as a sponsored transaction, so the buyer never pays
// network fees on top of the price. TESTNET ONLY.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import express from "express";
import { paymentMiddleware, x402ResourceServer } from "@x402/express";
import { x402Facilitator } from "@x402/core/facilitator";
import { ExactConcordiumScheme as FacilitatorScheme } from "@x402/concordium/exact/facilitator";
import { ExactConcordiumScheme as ServerScheme } from "@x402/concordium/exact/server";
import { getConcordiumGrpcUrl, parseGrpcUrl, toConcordiumFacilitatorSigner } from "@x402/concordium";
import { loadAccounts, fetchRetry, REGISTRY_MCP_URL, X402_NETWORK, type Role } from "./lib";

export const PRICE_MICRO_CCD = "500000"; // 0.5 CCD
export const PAID_PATH = "/v1/fleet-report";

interface AgentInfo {
  name: string;
  tokenId: string;
  badge: string;
  owner: string;
  cardUrl: string;
  registerTx: string;
}

function loadAgents(): Record<Role, AgentInfo> {
  const agents = JSON.parse(readFileSync("keys/agents.json", "utf8"));
  const cards = JSON.parse(readFileSync("keys/cards.json", "utf8"));
  const accounts = loadAccounts();
  const out = {} as Record<Role, AgentInfo>;
  for (const role of ["agent", "service"] as Role[]) {
    out[role] = {
      name: agents[role].name,
      tokenId: agents[role].tokenId,
      badge: agents[role].badge,
      owner: accounts[role].address,
      cardUrl: cards[role].liveUrl,
      registerTx: agents[role].registerTx,
    };
  }
  return out;
}

async function badgeStatus(badge: string): Promise<Record<string, unknown>> {
  try {
    const res = await fetchRetry(`${REGISTRY_MCP_URL}/v1/check-badge/${badge}`);
    return (await res.json()) as Record<string, unknown>;
  } catch (e) {
    return { error: `registry check unavailable: ${String(e).slice(0, 120)}` };
  }
}

export function createApp() {
  const accounts = loadAccounts();
  const agents = loadAgents();

  // --- x402 facilitator (in-process, sponsor = our sponsor account) ---
  const [host, port] = parseGrpcUrl(getConcordiumGrpcUrl(X402_NETWORK as never));
  const facilitatorSigner = toConcordiumFacilitatorSigner(
    accounts.sponsor.address,
    accounts.sponsor.signKey,
    { host, port, useTls: true },
  );
  const facilitator = new x402Facilitator().register(
    X402_NETWORK as never,
    new FacilitatorScheme({ signer: facilitatorSigner }),
  );

  // --- x402 resource server ---
  const resourceServer = new x402ResourceServer(facilitator as never).register(
    X402_NETWORK as never,
    new ServerScheme(),
  );

  const app = express();
  app.use(express.json());

  app.get("/health", (_req, res) => res.json({ ok: true, network: "concordium-testnet" }));

  app.get("/api/status", async (_req, res) => {
    const [buyer, seller] = await Promise.all([
      badgeStatus(agents.agent.badge),
      badgeStatus(agents.service.badge),
    ]);
    res.json({ network: "concordium-testnet", agents, registry: { buyer, seller } });
  });

  app.get("/", async (_req, res) => {
    const [buyer, seller] = await Promise.all([
      badgeStatus(agents.agent.badge),
      badgeStatus(agents.service.badge),
    ]);
    const row = (a: AgentInfo, check: Record<string, unknown>) => `
      <tr><td>${a.name}</td><td>${a.tokenId}</td><td><code>${a.badge}</code></td>
      <td>${(check as any)?.on_chain?.status ?? "?"}</td>
      <td>${(check as any)?.card_sha256 ? "hash matches chain" : "?"}</td>
      <td><a href="${a.cardUrl}">Agent Card</a></td></tr>`;
    res.type("html").send(`<!doctype html>
<html><head><meta charset="utf-8"><title>Ichika FDN — Trusted Agent (testnet)</title>
<style>body{font-family:system-ui;margin:2rem;max-width:62rem}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:.4rem .6rem}code{font-size:.85em}</style></head>
<body>
<h1>Ichika FDN — Trusted Agent</h1>
<p>On-chain identity for an AI agent team, on <b>Concordium testnet</b> (CIS-8004 Agent Registry,
contract 12802/0). The buyer agent verifies the seller's <i>Verified by Concordium</i> badge in the
registry, then pays per request over <b>x402</b> (exact scheme, sponsored transactions).</p>
<h2>Registered agents</h2>
<table><tr><th>Agent</th><th>Token</th><th>Badge</th><th>Status</th><th>Card</th><th></th></tr>
${row(agents.agent, buyer)}
${row(agents.service, seller)}
</table>
<h2>Paid service</h2>
<p><code>GET ${PAID_PATH}</code> — fleet status report, <b>0.5 test CCD</b> per request via x402.
Run <code>npm run demo</code> to watch the buyer verify the badge and pay.</p>
</body></html>`);
  });

  // --- the paid endpoint, gated by the x402 middleware ---
  app.use(
    paymentMiddleware(
      {
        [`GET ${PAID_PATH}`]: {
          accepts: [
            {
              scheme: "exact",
              network: X402_NETWORK,
              payTo: accounts.service.address,
              price: { amount: PRICE_MICRO_CCD, asset: "CCD" },
            },
          ],
          description: "Ichika FDN fleet status report (Concordium testnet)",
          mimeType: "application/json",
        },
      } as never,
      resourceServer,
    ),
  );

  app.get(PAID_PATH, (req, res) => {
    const roster = [agents.agent, agents.service].map((a) => ({
      name: a.name,
      tokenId: a.tokenId,
      badge: a.badge,
      owner: a.owner,
    }));
    const digest = createHash("sha256")
      .update(JSON.stringify(roster))
      .digest("hex");
    res.json({
      service: "Alora Status Service",
      report: "Ichika FDN fleet status",
      generatedAt: new Date().toISOString(),
      network: "concordium-testnet",
      fleet: roster,
      fleetDigestSha256: digest,
      paidBy: (req.headers["payment-signature"] ? "x402" : "unknown") as string,
      note: "Delivered after an x402 payment settled on Concordium testnet (sponsored transaction).",
    });
  });

  return app;
}

export function startServer(port = 4021) {
  const app = createApp();
  return app.listen(port, () => {
    console.log(`Alora Status Service listening on http://localhost:${port} (Concordium testnet)`);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startServer(Number(process.env.PORT ?? 4021));
}
