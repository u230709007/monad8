import { readFile } from "node:fs/promises";

const deployment = JSON.parse(await readFile(new URL("../../contracts/deployments/10143.json", import.meta.url), "utf8"));
const rpc = process.env.MONAD_RPC_URL || "https://testnet-rpc.monad.xyz";

async function request(method, params) {
  const response = await fetch(rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`RPC HTTP ${response.status}`);
  const data = await response.json();
  if (data.error) throw new Error(data.error.message);
  return data.result;
}

try {
  const chainId = Number(await request("eth_chainId", []));
  if (chainId !== deployment.chainId) throw new Error(`Unexpected chain ID ${chainId}`);
  const code = await request("eth_getCode", [deployment.vault, "latest"]);
  if (!code || code === "0x") throw new Error("No deployed code at vault address");
  console.log(`Monad testnet vault: ${deployment.vault} (${(code.length - 2) / 2} bytes)`);
} catch (error) {
  console.error(`Deployment verification failed: ${error.message}`);
  process.exitCode = 1;
}
