// Builds each agent's Agent Card with the hosted Agent Registry MCP, hosts the
// exact bytes publicly, and pins the card URL + SHA-256 on chain (setAgentURI).
//
// The card's canonical `url` is the file's future home in the public repo.
// Until the repo is published, the identical bytes are mirrored on a public
// file host and the registry points at the live mirror, so verification works
// today. After the repo is pushed, re-pin with:  npx tsx scripts/card.ts --repin
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const execFileAsync = promisify(execFile);

/** GET raw bytes via curl — Node's fetch is dropped by this host's edge, curl is not. */
async function getBytes(url: string): Promise<Buffer> {
  const { stdout } = await execFileAsync(
    "curl",
    ["-sL", "--fail", "-A", "Mozilla/5.0", url],
    { encoding: "buffer", maxBuffer: 10 * 1024 * 1024 },
  );
  return stdout as unknown as Buffer;
}
import { loadAccounts, grpcClient, mcp, sendBuiltTx, txLink, fetchRetry, REGISTRY_MCP_URL, type Role } from "../src/lib";

const REPO_RAW = "https://raw.githubusercontent.com/ndus/concordium-trusted-agent/main/cards";
const client = grpcClient();
const accounts = loadAccounts();
const agents = JSON.parse(readFileSync("keys/agents.json", "utf8"));
const repin = process.argv.includes("--repin");

const CARDS: Record<
  Role,
  { file: string; description: string; skills: { id: string; name: string; description: string; tags: string[] }[] }
> = {
  agent: {
    file: "ichika-fdn.json",
    description:
      "Ichika FDN is the on-chain identity of an autonomous AI agent team (Ichika FDN, Alora and their worker bots) operated by one accountable human owner. The agent proves its registry identity before acting, and pays other agents per request over x402 on Concordium testnet.",
    skills: [
      {
        id: "verify-before-pay",
        name: "Verify before paying",
        description:
          "Checks a counterparty agent's Verified by Concordium badge in the CIS-8004 Agent Registry before entering a paid interaction.",
        tags: ["identity", "cis-8004", "trust"],
      },
      {
        id: "x402-buyer",
        name: "x402 buyer",
        description:
          "Pays other agents per request over x402 (exact scheme, sponsored transactions) in test CCD on Concordium testnet.",
        tags: ["x402", "payments"],
      },
    ],
  },
  service: {
    file: "alora-status-service.json",
    description:
      "Alora Status Service is a seller agent of the Ichika FDN team. It sells a signed fleet status report (team roster, on-chain identity references and a freshness digest) to other agents for 0.5 test CCD per request over x402 on Concordium testnet, settled with sponsored transactions.",
    skills: [
      {
        id: "fleet-report",
        name: "Fleet status report",
        description:
          "Returns a JSON status report of the Ichika FDN agent fleet. Paid endpoint: GET /v1/fleet-report, priced at 0.5 CCD via x402 (exact scheme).",
        tags: ["x402", "reporting", "a2a"],
      },
    ],
  },
  sponsor: { file: "", description: "", skills: [] },
};

async function uploadCard(filePath: string, expectedHash: string): Promise<string> {
  const bytes = readFileSync(filePath);
  const form = new FormData();
  form.set("files[]", new Blob([bytes], { type: "application/json" }), filePath.split("/").pop());
  const res = await fetchRetry("https://pomf2.lain.la/upload.php", {
    method: "POST",
    headers: { "user-agent": "Mozilla/5.0" },
    body: form,
  });
  const body = (await res.json()) as any;
  const url: string | undefined = body?.files?.[0]?.url;
  if (!res.ok || !body?.success || !url) {
    throw new Error(`card upload failed: HTTP ${res.status} ${JSON.stringify(body).slice(0, 200)}`);
  }
  // Quality gate: the hosted copy must be byte-identical, or the on-chain
  // metadata hash would not verify. Never pin a URL that fails this check.
  const fetched = await getBytes(url);
  const fetchedHash = createHash("sha256").update(fetched).digest("hex");
  if (fetchedHash !== expectedHash) {
    throw new Error(`hosted card hash mismatch: ${fetchedHash} != ${expectedHash}`);
  }
  return url;
}

mkdirSync("cards", { recursive: true });
const out: Record<string, unknown> = {};

for (const role of ["agent", "service"] as Role[]) {
  const spec = CARDS[role];
  const rec = agents[role];
  const owner = accounts[role].address;
  const canonicalUrl = `${REPO_RAW}/${spec.file}`;
  const filePath = `cards/${spec.file}`;

  let cardJson: string;
  let hash: string;
  if (repin) {
    cardJson = readFileSync(filePath, "utf8");
    hash = createHash("sha256").update(cardJson).digest("hex");
  } else {
    const built = await mcp("build_agent_card", {
      name: rec.name,
      description: spec.description,
      agent_uri: canonicalUrl,
      owner_account: owner,
      token_id: rec.tokenId,
      skills: spec.skills,
      provider: { organization: "Ichika FDN", url: "https://github.com/ndus/concordium-trusted-agent" },
      documentation_url: "https://github.com/ndus/concordium-trusted-agent",
    });
    cardJson = built.agent_card_json;
    hash = built.metadata_hash_hex;
    writeFileSync(filePath, cardJson);
    const ours = createHash("sha256").update(cardJson).digest("hex");
    if (ours !== hash) throw new Error(`${rec.name}: local hash ${ours} != MCP hash ${hash}`);
  }

  const liveUrl = repin ? canonicalUrl : await uploadCard(filePath, hash);
  const built = await mcp("build_set_agent_uri", {
    token_id: rec.tokenId,
    agent_uri: liveUrl,
    metadata_hash_hex: hash,
    sender: owner,
  });
  const tx = await sendBuiltTx(client, accounts[role], built);
  console.log(`${rec.name}: card pinned at ${liveUrl}`);
  console.log(`  setAgentURI tx: ${txLink(tx)}`);

  const check = await (await fetchRetry(`${REGISTRY_MCP_URL}/v1/check-badge/${rec.badge}`)).json();
  const verify = await mcp("verify_agent_card", { token_id: rec.tokenId }).catch((e) => ({ error: String(e) }));
  console.log(`  check-badge: ${JSON.stringify(check).slice(0, 300)}`);
  console.log(`  verify_agent_card: ${JSON.stringify(verify).slice(0, 300)}`);
  out[role] = { canonicalUrl, liveUrl, sha256: hash, pinTx: tx, checkBadge: check, verify };
}
writeFileSync("keys/cards.json", JSON.stringify(out, null, 2), { mode: 0o600 });
console.log("saved keys/cards.json");
