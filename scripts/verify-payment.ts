// Independently verifies the x402 payment transaction on chain and prints
// post-payment balances. Evidence shape (Concordium block item summary):
// sender = buyer, transfer.amount/to = the paid service, sponsor = the
// facilitator account that paid the transaction fee (sender cost is 0).
import { readFileSync } from "node:fs";
import { AccountAddress, TransactionHash } from "@concordium/web-sdk";
import { grpcClient, loadAccounts } from "../src/lib";

const hashHex = process.argv[2] ?? JSON.parse(readFileSync("keys/payment.json", "utf8")).paymentTx;
const client = grpcClient();
const status: any = await client.getBlockItemStatus(TransactionHash.fromHexString(hashHex));
const s = status?.outcome?.summary;
console.log("status:", status?.status);
const micro = (v: any) => Number(v?.microCcdAmount ?? v);
const addr = (v: any) => v?.address ?? String(v);
console.log("type:", s?.transactionType, "| sender (buyer):", addr(s?.sender));
if (s?.transfer) {
  console.log(`transferred ${micro(s.transfer.amount) / 1e6} CCD -> ${addr(s.transfer.to)} (seller)`);
}
if (s?.sponsor) {
  console.log(`sponsored by ${addr(s.sponsor.sponsor)}, fee paid by sponsor: ${micro(s.sponsor.cost) / 1e6} CCD`);
}
console.log("sender fee cost:", s?.cost, "| energy:", s?.energyCost?.value?.toString());
for (const [role, a] of Object.entries(loadAccounts())) {
  const info = await client.getAccountInfo(AccountAddress.fromBase58(a.address));
  console.log(role, "balance:", Number((info.accountAmount as any).microCcdAmount) / 1e6, "CCD");
}
