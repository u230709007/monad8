import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm, symlink } from "node:fs/promises";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, http, parseEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { createSiweMessage } from "viem/siwe";

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.dirname(web);
// Public Anvil development accounts. Never use on a public network.
const deployer = privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80");
const relayer = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
const worker = privateKeyToAccount("0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function ready(check, label, processHandle) {
  for (let i = 0; i < 120; i++) {
    if (processHandle.exitCode !== null) throw new Error(`${label} exited with ${processHandle.exitCode}`);
    try { if (await check()) return; } catch { /* Wait for startup. */ }
    await sleep(500);
  }
  throw new Error(`${label} did not start`);
}

function stop(child) {
  if (!child || !child.pid || child.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true });
  else child.kill("SIGTERM");
}

let anvil, next, temp;
let output = "";
function capture(child) {
  child.stdout?.on("data", (chunk) => { output = (output + chunk).slice(-12000); });
  child.stderr?.on("data", (chunk) => { output = (output + chunk).slice(-12000); });
  child.on("error", (error) => { output += error.message; });
  return child;
}

try {
  const artifact = JSON.parse(await readFile(path.join(root, "contracts/out/TaskPayoutVault.sol/TaskPayoutVault.json"), "utf8"));
  const chainPort = await freePort();
  const rpc = `http://127.0.0.1:${chainPort}`;
  anvil = capture(spawn("anvil", ["--silent", "--host", "127.0.0.1", "--port", String(chainPort), "--chain-id", "31337"], { windowsHide: true, stdio: "ignore" }));
  const publicClient = createPublicClient({ transport: http(rpc) });
  await ready(async () => (await publicClient.getChainId()) === 31337, "Anvil", anvil);
  const wallet = createWalletClient({ account: deployer, transport: http(rpc) });
  const deployHash = await wallet.deployContract({
    abi: artifact.abi, bytecode: artifact.bytecode.object,
    args: [deployer.address, relayer.address, 0n],
  });
  const deployment = await publicClient.waitForTransactionReceipt({ hash: deployHash });
  assert.equal(deployment.status, "success");
  const vault = deployment.contractAddress;
  assert.ok(vault);
  const funding = await wallet.writeContract({ address: vault, abi: artifact.abi, functionName: "fund", value: parseEther("100") });
  assert.equal((await publicClient.waitForTransactionReceipt({ hash: funding })).status, "success");

  // Copy source into a disposable app. No existing database or .env file is used.
  temp = await mkdtemp(path.join(os.tmpdir(), "monalyst-flow-"));
  for (const name of ["src", "package.json", "next.config.ts", "tsconfig.json", "next-env.d.ts", "postcss.config.mjs"]) {
    await cp(path.join(web, name), path.join(temp, name), { recursive: true }).catch((error) => {
      if (error.code !== "ENOENT" || name !== "postcss.config.mjs") throw error;
    });
  }
  await symlink(path.join(web, "node_modules"), path.join(temp, "node_modules"), process.platform === "win32" ? "junction" : "dir");
  await readFile(path.join(root, "sdk/dist/index.js"));
  const port = await freePort();
  const base = `http://localhost:${port}`;
  next = capture(spawn(process.execPath, [path.join(web, "node_modules/next/dist/bin/next"), "dev", "--webpack", "--hostname", "localhost", "--port", String(port)], {
    cwd: temp, windowsHide: true,
    env: {
      ...process.env, NODE_ENV: "development", VERCEL: "", TURSO_DATABASE_URL: "", TURSO_AUTH_TOKEN: "",
      DATABASE_PATH: path.join(temp, "test.db"), CHAIN_ID: "31337", RPC_URL: rpc,
      VAULT_ADDRESS: vault, RELAYER_PRIVATE_KEY: "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
      DIDIT_API_KEY: "", DIDIT_WORKFLOW_ID: "", IDENTITY_DEMO: "1", REVIEWER_ADDRESSES: "",
    },
  }));
  await ready(async () => (await fetch(`${base}/api/auth/nonce`)).ok, "Next", next);

  async function request(url, { cookie, body, method = body ? "POST" : "GET" } = {}) {
    const response = await fetch(base + url, {
      method, headers: { ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await response.json();
    assert.ok(response.ok, `${url}: ${response.status} ${JSON.stringify(data)}`);
    return { data, cookie: response.headers.getSetCookie()[0]?.split(";")[0] };
  }
  async function login(account, reviewer = false) {
    const { data: { nonce } } = await request("/api/auth/nonce");
    const message = createSiweMessage({ address: account.address, domain: `localhost:${port}`, uri: base, version: "1", chainId: 31337, nonce });
    const signature = await account.signMessage({ message });
    const { cookie } = await request("/api/auth/verify", { body: { message, signature, reviewer } });
    assert.ok(cookie);
    return cookie;
  }

  const workerCookie = await login(worker);
  const reviewerCookie = await login(deployer, true);
  const project = "response-comparison";
  await request("/api/timesheet", { cookie: workerCookie, body: { project, action: "start" } });
  const { data: nextTask } = await request(`/api/tasks/next?project=${project}`, { cookie: workerCookie });
  assert.ok(nextTask.task);
  const before = await publicClient.getBalance({ address: worker.address });
  await sleep(4100);
  const { data: submitted } = await request("/api/tasks/submit", {
    cookie: workerCookie,
    body: { taskId: nextTask.task.id, answer: { choice: "A", rationale: "Water boils at 100 degrees Celsius at sea level; the response also explains how pressure changes the boiling point." } },
  });
  assert.equal(submitted.status, "approved");
  assert.ok(submitted.quality.score >= 65);
  assert.equal(submitted.payment.status, "confirmed");
  assert.equal(submitted.payment.paidOut, true);
  const receipt = await publicClient.waitForTransactionReceipt({ hash: submitted.payment.txHash });
  assert.equal(receipt.status, "success");
  assert.equal((await publicClient.getBalance({ address: worker.address })) - before, BigInt(submitted.amount) * 10n ** 12n);
  console.log("PASS automatic task → approved → confirmed local payout", submitted.payment.txHash);

  const manualProject = "translation-quality";
  await request("/api/timesheet", { cookie: workerCookie, body: { project, action: "pause" } });
  await request("/api/timesheet", { cookie: workerCookie, body: { project: manualProject, action: "start" } });
  const { data: manual } = await request(`/api/tasks/next?project=${manualProject}`, { cookie: workerCookie });
  await sleep(4100);
  const { data: pending } = await request("/api/tasks/submit", {
    cookie: workerCookie, body: { taskId: manual.task.id, answer: { score: 5, comment: "The Turkish translation preserves the request to back up files before updating." } },
  });
  assert.equal(pending.status, "pending_review");
  assert.equal(pending.payment, null);
  const { data: queue } = await request("/api/review", { cookie: reviewerCookie });
  assert.ok(queue.queue.find((item) => item.id === pending.submissionId)?.quality);
  const manualBefore = await publicClient.getBalance({ address: worker.address });
  const { data: approved } = await request("/api/review", {
    cookie: reviewerCookie, body: { submissionId: pending.submissionId, decision: "approve" },
  });
  assert.equal(approved.payment.status, "confirmed");
  assert.equal((await publicClient.waitForTransactionReceipt({ hash: approved.payment.txHash })).status, "success");
  assert.equal((await publicClient.getBalance({ address: worker.address })) - manualBefore, BigInt(pending.amount) * 10n ** 12n);
  console.log("PASS manual task → reviewer approval → confirmed local payout", approved.payment.txHash);
} catch (error) {
  console.error(error);
  console.error(output);
  process.exitCode = 1;
} finally {
  stop(next);
  stop(anvil);
  if (temp) await rm(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }).catch((error) => console.error("Temporary directory cleanup:", error.message));
}
