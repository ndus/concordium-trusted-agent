// End-to-end demo: start the Alora Status Service locally, then let the
// Ichika FDN buyer agent verify the seller's badge and pay for a fleet report
// over x402 on Concordium testnet. Prints the full evidence trail.
import { startServer } from "./server";
import { runBuyerFlow } from "./client";

const PORT = 4021;
const base = `http://localhost:${PORT}`;

const server = startServer(PORT);
try {
  // Wait for the service to come up.
  for (let i = 0; i < 30; i++) {
    try {
      const h = await fetch(`${base}/health`);
      if (h.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }

  console.log("\n=== Ichika FDN buyer flow ===");
  const result = await runBuyerFlow(base);
  console.log("\n=== Fleet report (paid content) ===");
  console.log(JSON.stringify(result.report, null, 2));
  console.log("\n=== Payment evidence ===");
  console.log("tx hash:", result.paymentTx);
  console.log("explorer:", result.explorer);
} finally {
  server.close();
}
