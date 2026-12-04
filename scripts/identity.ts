// Creates a fresh Concordium TESTNET identity from the testnet identity provider.
// Testnet identities are issued without document verification. The seed phrase and
// identity object are stored under keys/ (mode 600, git-ignored). TESTNET ONLY —
// these keys must never be used on mainnet.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { generateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { ConcordiumHdWallet, createIdentityRequestWithKeys } from "@concordium/web-sdk";
import { ConcordiumGRPCNodeClient, credentials } from "@concordium/web-sdk/nodejs";
import { GRPC_HOST, GRPC_PORT } from "../src/lib";

const SEED_FILE = "keys/seed.txt";
const ID_FILE = "keys/identity.json";
const IP_INDEX = 0; // testnet identity provider 0
const IDENTITY_INDEX = 0;
const REDIRECT_URI = "http://localhost:4100/identity";

// 1. Seed phrase (generate once, reuse on re-runs).
const seed = existsSync(SEED_FILE)
  ? readFileSync(SEED_FILE, "utf8").trim()
  : generateMnemonic(wordlist, 256);
writeFileSync(SEED_FILE, seed, { mode: 0o600 });
const wallet = ConcordiumHdWallet.fromSeedPhrase(seed, "Testnet");

// 2. Identity provider info + global cryptographic parameters.
const providers = (await (
  await fetch("https://wallet-proxy.testnet.concordium.com/v2/ip_info")
).json()) as any[];
const provider = providers.find((p) => p.ipInfo.ipIdentity === IP_INDEX);
if (!provider) throw new Error(`identity provider ${IP_INDEX} not found`);
const client = new ConcordiumGRPCNodeClient(GRPC_HOST, GRPC_PORT, credentials.createSsl());
const globalContext = await client.getCryptographicParameters();

// 3. Build the identity request from HD-wallet-derived identity secrets.
const identityRequest = createIdentityRequestWithKeys({
  arsInfos: provider.arsInfos,
  arThreshold: Math.min(Object.keys(provider.arsInfos).length - 1, 255),
  ipInfo: provider.ipInfo,
  globalContext,
  idCredSec: wallet.getIdCredSec(IP_INDEX, IDENTITY_INDEX).toString("hex"),
  prfKey: wallet.getPrfKey(IP_INDEX, IDENTITY_INDEX).toString("hex"),
  blindingRandomness: wallet
    .getSignatureBlindingRandomness(IP_INDEX, IDENTITY_INDEX)
    .toString("hex"),
});

// 4. Start issuance at the IdP; the testnet IdP answers with a placeholder
//    attribute form. Submit it back programmatically.
const params = new URLSearchParams({
  scope: "identity",
  response_type: "code",
  redirect_uri: REDIRECT_URI,
  state: JSON.stringify({ idObjectRequest: identityRequest }),
});
let res = await fetch(`${provider.metadata.issuanceStart}?${params}`, { redirect: "manual" });
const verifyUrl = res.headers.get("location");
if (!verifyUrl) throw new Error(`issuance start: HTTP ${res.status}, no redirect`);
const html = await (await fetch(verifyUrl)).text();
const form = new URLSearchParams();
for (const tag of html.match(/<input[^>]*>/g) ?? []) {
  const name = tag.match(/name="([^"]*)"/)?.[1];
  if (!name || name === "fail") continue;
  form.set(name, tag.match(/value="([^"]*)"/)?.[1] ?? "");
}
form.set("expiry", "2030-01");
res = await fetch(new URL("/api/submit", verifyUrl), {
  method: "POST",
  body: form,
  redirect: "manual",
});

// 5. Follow the redirect chain back to our redirect URI and take the code_uri.
let location = res.headers.get("location");
while (location && !location.startsWith(REDIRECT_URI)) {
  res = await fetch(new URL(location, verifyUrl), { redirect: "manual" });
  location = res.headers.get("location");
}
if (!location) throw new Error(`issuance did not redirect back (HTTP ${res.status})`);
const codeUri = new URL(location.replace("#", "?")).searchParams.get("code_uri");
if (!codeUri) throw new Error("no code_uri in the IdP redirect");

// 6. Poll until the identity object is issued.
for (let attempt = 0; attempt < 60; attempt++) {
  const poll = (await (await fetch(codeUri)).json()) as any;
  if (poll.status === "done") {
    writeFileSync(
      ID_FILE,
      JSON.stringify(
        { ipIndex: IP_INDEX, identityIndex: IDENTITY_INDEX, identityObject: poll.token.identityObject.value },
        null,
        2,
      ),
      { mode: 0o600 },
    );
    console.log("identity issued and saved to keys/identity.json");
    process.exit(0);
  }
  if (poll.status === "error") throw new Error(`identity rejected: ${poll.detail}`);
  await new Promise((r) => setTimeout(r, 3000));
}
throw new Error("identity issuance timed out");
