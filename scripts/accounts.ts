// Deploys three TESTNET accounts from the test identity and funds each from the
// official testnet faucet (one drop per account, requested immediately after the
// account exists and before any other incoming transaction):
//   cred 0 -> agent    (owns the Ichika FDN agent NFT; x402 buyer)
//   cred 1 -> service  (Alora Status Service; x402 seller / payTo)
//   cred 2 -> sponsor  (x402 facilitator sponsor; pays settlement fees)
import { readFileSync, writeFileSync } from "node:fs";
import { mnemonicToSeedSync } from "@scure/bip39";
import {
  AccountAddress,
  ConcordiumHdWallet,
  TransactionExpiry,
  createCredentialPayload,
  serializeCredentialDeploymentPayload,
  getAccountAddress,
  signCredentialTransaction,
} from "@concordium/web-sdk";
import { ConcordiumGRPCNodeClient, credentials } from "@concordium/web-sdk/nodejs";
import { GRPC_HOST, GRPC_PORT, type Role } from "../src/lib";

const ROLES: Role[] = ["agent", "service", "sponsor"];
const FAUCET = "https://wallet-proxy.testnet.concordium.com/v0/testnetGTUDrop";

const seed = readFileSync("keys/seed.txt", "utf8").trim();
const { ipIndex, identityIndex, identityObject } = JSON.parse(
  readFileSync("keys/identity.json", "utf8"),
);
const wallet = ConcordiumHdWallet.fromSeedPhrase(seed, "Testnet");
const providers = (await (
  await fetch("https://wallet-proxy.testnet.concordium.com/v2/ip_info")
).json()) as any[];
const provider = providers.find((p) => p.ipInfo.ipIdentity === ipIndex);
const client = new ConcordiumGRPCNodeClient(GRPC_HOST, GRPC_PORT, credentials.createSsl());
const globalContext = await client.getCryptographicParameters();

const accounts: Record<string, { address: string; signKey: string }> = {};
for (const [credNumber, role] of ROLES.entries()) {
  const expiry = TransactionExpiry.fromDate(new Date(Date.now() + 360_000));
  const tx = createCredentialPayload(
    {
      ipInfo: provider.ipInfo,
      globalContext,
      arsInfos: provider.arsInfos,
      idObject: identityObject,
      revealedAttributes: [],
      seedAsHex: Buffer.from(mnemonicToSeedSync(seed)).toString("hex"),
      net: "Testnet",
      identityIndex,
      credNumber,
    } as never,
    expiry,
  );
  const signKey = wallet.getAccountSigningKey(ipIndex, identityIndex, credNumber);
  const address = getAccountAddress(tx.unsignedCdi.credId).address;
  accounts[role] = { address, signKey: signKey.toString("hex") };

  let exists = true;
  try {
    await client.getAccountInfo(getAccountAddress(tx.unsignedCdi.credId));
  } catch {
    exists = false;
  }
  if (!exists) {
    const signature = await signCredentialTransaction(tx, signKey.toString("hex"));
    const hash = await client.sendCredentialDeploymentTransaction(
      serializeCredentialDeploymentPayload([signature], tx),
      expiry,
    );
    await client.waitForTransactionFinalization(hash);
    console.log(`${role}: account created at ${address}`);
  } else {
    console.log(`${role}: account already exists at ${address}`);
  }

  // Faucet drop (one per account). A non-200 here is reported, not fatal:
  // an account that already received funds is no longer eligible.
  const drop = await fetch(`${FAUCET}/${address}`, { method: "PUT" });
  console.log(`${role}: faucet request -> HTTP ${drop.status}`);
}
writeFileSync("keys/accounts.json", JSON.stringify(accounts, null, 2), { mode: 0o600 });

// Report balances after a short wait for the drops to land.
await new Promise((r) => setTimeout(r, 5000));
for (const role of ROLES) {
  const info = await client.getAccountInfo(AccountAddress.fromBase58(accounts[role].address));
  const micro = (info.accountAmount as any).microCcdAmount ?? (info.accountAmount as any);
  console.log(`${role}: balance ${Number(micro) / 1e6} CCD`);
}
console.log("accounts saved to keys/accounts.json");
