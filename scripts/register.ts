// Registers both agents in the CIS-8004 Agent Registry on testnet:
//   - "Ichika FDN"            owned by the `agent` account   (the buyer / team identity)
//   - "Alora Status Service"  owned by the `service` account (the x402 seller)
// Registration payloads are built by Concordium's hosted Agent Registry MCP;
// the owner accounts sign and submit them here. Results go to keys/agents.json.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { loadAccounts, grpcClient, mcp, sendBuiltTx, txLink, type Role } from "../src/lib";

const client = grpcClient();
const accounts = loadAccounts();

interface AgentRecord {
  role: Role;
  name: string;
  tokenId: string;
  badge: string;
  registerTx: string;
}

const PLAN: { role: Role; name: string }[] = [
  { role: "agent", name: "Ichika FDN" },
  { role: "service", name: "Alora Status Service" },
];

const existing: Record<string, AgentRecord> = existsSync("keys/agents.json")
  ? JSON.parse(readFileSync("keys/agents.json", "utf8"))
  : {};

for (const { role, name } of PLAN) {
  if (existing[role]) {
    console.log(`${name}: already registered (token ${existing[role].tokenId})`);
    continue;
  }
  const owner = accounts[role].address;
  const built = await mcp("build_register", { sender: owner });
  const hash = await sendBuiltTx(client, accounts[role], built);
  const after = await mcp("agents_by_owner", { owner_account: owner });
  const mine = (after.agents as any[]).sort((a, b) => Number(b.token_id) - Number(a.token_id))[0];
  if (!mine) throw new Error(`${name}: registered but not found in agents_by_owner`);
  const ta = await mcp("token_address", {
    contract_index: 12802,
    contract_subindex: 0,
    token_id: String(mine.token_id),
  });
  existing[role] = {
    role,
    name,
    tokenId: String(mine.token_id),
    badge: ta.token_address,
    registerTx: hash,
  };
  console.log(`${name}: token_id=${mine.token_id} badge=${mine.token_address}`);
  console.log(`  register tx: ${txLink(hash)}`);
}
writeFileSync("keys/agents.json", JSON.stringify(existing, null, 2), { mode: 0o600 });
console.log("saved keys/agents.json");
