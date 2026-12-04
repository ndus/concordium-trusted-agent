// Shared helpers for the Ichika FDN — Trusted Agent build (Concordium TESTNET only).
// Keys never leave the keys/ directory; nothing in this file prints secret material.
import { readFileSync } from "node:fs";
import {
  AccountAddress,
  AccountTransactionType,
  CcdAmount,
  ContractAddress,
  Energy,
  Parameter,
  ReceiveName,
  TransactionExpiry,
  buildBasicAccountSigner,
  signTransaction,
} from "@concordium/web-sdk";
import { ConcordiumGRPCNodeClient, credentials } from "@concordium/web-sdk/nodejs";

export const NETWORK = "testnet" as const;
export const GRPC_HOST = "grpc.testnet.concordium.com";
export const GRPC_PORT = 20000;
export const EXPLORER = "https://testnet.ccdscan.io";
export const REGISTRY_MCP_URL = "https://agent-registry-mcp.concordium.com";
/** CIS-8004 Agent Registry on testnet (from the hosted MCP `contract_info`). */
export const CIS8004 = { index: 12802, subindex: 0 };
/** CIS-8 External Key Registry on testnet. */
export const CIS8 = { index: 12801, subindex: 0 };
/** x402 CAIP-2 network id for Concordium testnet. */
export const X402_NETWORK = "ccd:4221332d34e1694168c2a0c0b3fd0f27";

export type Role = "agent" | "service" | "sponsor";
export interface AccountKeys {
  address: string;
  signKey: string;
}

export function loadAccounts(): Record<Role, AccountKeys> {
  return JSON.parse(readFileSync("keys/accounts.json", "utf8"));
}

export function grpcClient(): ConcordiumGRPCNodeClient {
  return new ConcordiumGRPCNodeClient(GRPC_HOST, GRPC_PORT, credentials.createSsl());
}

export const txLink = (hash: string) => `${EXPLORER}/?dcount=1&dentity=transaction&dhash=${hash}`;

/** fetch with retries — the egress proxy intermittently drops Node connections. */
export async function fetchRetry(url: string, init?: RequestInit, attempts = 4): Promise<Response> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fetch(url, init);
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  throw lastErr;
}

/** Call a tool on Concordium's hosted Agent Registry MCP service (holds no keys). */
export async function mcp<T = any>(name: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetchRetry(`${REGISTRY_MCP_URL}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: { network: NETWORK, ...args } },
    }),
  });
  const text = await res.text();
  const line = text.split("\n").find((l) => l.startsWith("data: "));
  const body = JSON.parse(line ? line.slice(6) : text);
  if (body.error || body.result?.isError) {
    throw new Error(`${name} failed: ${JSON.stringify(body.error ?? body.result?.content).slice(0, 600)}`);
  }
  return (body.result.structuredContent ?? JSON.parse(body.result.content[0].text)) as T;
}

/** Sign and submit an account transaction from one of our testnet accounts. */
export async function sendAccountTx(
  client: ConcordiumGRPCNodeClient,
  account: AccountKeys,
  type: AccountTransactionType,
  payload: unknown,
): Promise<string> {
  const sender = AccountAddress.fromBase58(account.address);
  const { nonce } = await client.getNextAccountNonce(sender);
  const tx = {
    header: { expiry: TransactionExpiry.futureMinutes(10), nonce, sender },
    payload,
    type,
  } as never;
  const signature = await signTransaction(tx, buildBasicAccountSigner(account.signKey));
  const hash = await client.sendAccountTransaction(tx, signature);
  const outcome = await client.waitForTransactionFinalization(hash);
  const summary = outcome.summary as any;
  if (summary?.transactionType === "failed") {
    throw new Error(`transaction rejected: ${JSON.stringify(summary.rejectReason)}`);
  }
  return hash.toString();
}

/** Sign and submit a contract update whose payload was built by an MCP `build_*` tool. */
export function sendBuiltTx(
  client: ConcordiumGRPCNodeClient,
  account: AccountKeys,
  built: any,
): Promise<string> {
  return sendAccountTx(client, account, AccountTransactionType.Update, {
    amount: CcdAmount.zero(),
    address: ContractAddress.create(built.contract_address.index, built.contract_address.subindex),
    receiveName: ReceiveName.fromString(built.receive_name),
    message: Parameter.fromHexString(built.parameter_hex),
    maxContractExecutionEnergy: Energy.create(built.suggested_energy ?? 30000),
  });
}
