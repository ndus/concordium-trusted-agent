// Ichika FDN (buyer agent): verify the seller's badge in the CIS-8004 Agent
// Registry first — only then pay for its service over x402 on Concordium testnet.
//
//   1. check-badge (registry REST) must say the seller agent is Active with a
//      card whose SHA-256 matches the on-chain metadata hash.
//   2. GET the paid endpoint through an x402-aware fetch: the 402 challenge is
//      answered with a sender-signed sponsored transfer; the facilitator
//      co-signs, submits, and the service is delivered with a receipt.
import { readFileSync, writeFileSync } from "node:fs";
import { AccountAddress, buildBasicAccountSigner } from "@concordium/web-sdk";
import { x402Client } from "@x402/core/client";
import { wrapFetchWithPayment } from "@x402/fetch";
import { decodePaymentResponseHeader } from "@x402/core/http";
import { ExactConcordiumScheme } from "@x402/concordium/exact/client";
import { loadAccounts, fetchRetry, mcp, txLink, REGISTRY_MCP_URL, X402_NETWORK } from "./lib";
import { PAID_PATH } from "./server";

export interface BuyerResult {
  sellerBadge: string;
  badgeActive: boolean;
  cardVerified: boolean;
  report: unknown;
  paymentTx: string | null;
  explorer: string | null;
}

export async function runBuyerFlow(baseUrl: string): Promise<BuyerResult> {
  const accounts = loadAccounts();
  const agents = JSON.parse(readFileSync("keys/agents.json", "utf8"));
  const sellerBadge: string = agents.service.badge;

  // 1. Verify the seller in the registry before paying anything.
  const checkRes = await fetchRetry(`${REGISTRY_MCP_URL}/v1/check-badge/${sellerBadge}`);
  const check = (await checkRes.json()) as any;
  const badgeActive = check?.on_chain?.status === "Active" && (check?.issues ?? []).length === 0;
  const verify = await mcp("verify_agent_card", { token_id: agents.service.tokenId }).catch(
    () => ({ match: false }),
  );
  const cardVerified = (verify as any)?.match === true;
  console.log(`seller badge ${sellerBadge}: active=${badgeActive}, card verified=${cardVerified}`);
  if (!badgeActive || !cardVerified) {
    throw new Error("seller badge did not verify — refusing to pay");
  }

  // 2. Pay per request over x402 from the account that owns the buyer agent.
  const scheme = new ExactConcordiumScheme({
    accountAddress: AccountAddress.fromBase58(accounts.agent.address),
    signer: buildBasicAccountSigner(accounts.agent.signKey),
  });
  // Spend controls: this buyer only ever pays in test CCD on Concordium
  // testnet, and never more than the 0.5 CCD price of the service per payment.
  const client = new x402Client().register(X402_NETWORK as never, scheme as never);
  client.setSpendControls({
    allowedAssets: [
      { network: X402_NETWORK as never, asset: "CCD", maxAmountPerPayment: "500000" },
    ],
  });
  const payingFetch = wrapFetchWithPayment(fetch, client);

  const res = await payingFetch(`${baseUrl}${PAID_PATH}`);
  if (res.status !== 200) {
    throw new Error(`paid request failed: HTTP ${res.status} ${await res.text()}`);
  }
  const report = await res.json();
  let paymentTx: string | null = null;
  const receipt = res.headers.get("payment-response");
  if (receipt) {
    const decoded = decodePaymentResponseHeader(receipt) as any;
    paymentTx = decoded?.transaction ?? null;
  }
  const result: BuyerResult = {
    sellerBadge,
    badgeActive,
    cardVerified,
    report,
    paymentTx,
    explorer: paymentTx ? txLink(paymentTx) : null,
  };
  writeFileSync("keys/payment.json", JSON.stringify(result, null, 2), { mode: 0o600 });
  return result;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const base = process.env.SERVICE_URL ?? "http://localhost:4021";
  const result = await runBuyerFlow(base);
  console.log("report:", JSON.stringify(result.report, null, 2));
  console.log("payment tx:", result.paymentTx);
  console.log("explorer:", result.explorer);
}
