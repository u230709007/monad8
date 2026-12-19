import "server-only";
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  http,
  keccak256,
  toHex,
  type Address,
  type Hash,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { vaultAbi } from "./abi";
import { installId } from "./db";
import { fromWei, toWei } from "./money";

const chainId = Number(process.env.CHAIN_ID ?? 31337);
const rpcUrl = process.env.RPC_URL ?? "http://127.0.0.1:8545";

export const chain = defineChain({
  id: chainId,
  name: chainId === 10143 ? "Monad Testnet" : chainId === 143 ? "Monad" : "Local",
  nativeCurrency: { name: "MON", symbol: "MON", decimals: 18 },
  rpcUrls: { default: { http: [rpcUrl] } },
});

export const publicClient = createPublicClient({ chain, transport: http(rpcUrl) });

export function chainConfigured(): boolean {
  return Boolean(process.env.VAULT_ADDRESS && process.env.RELAYER_PRIVATE_KEY);
}

function vaultAddress(): Address {
  const v = process.env.VAULT_ADDRESS;
  if (!v) throw new Error("VAULT_ADDRESS is not set");
  return v as Address;
}

function relayer() {
  const key = process.env.RELAYER_PRIVATE_KEY;
  if (!key) throw new Error("RELAYER_PRIVATE_KEY is not set");
  const account = privateKeyToAccount(key as `0x${string}`);
  return createWalletClient({ account, chain, transport: http(rpcUrl) });
}

/**
 * Stable on-chain id for a submission, so the vault can refuse paying it twice. Includes the
 * database's install id: submission ids restart after a DB reset and must not collide with
 * task ids the vault has already paid.
 */
export async function taskIdFor(submissionId: number | bigint): Promise<Hash> {
  return keccak256(toHex(`monalyst:${await installId()}:submission:${submissionId}`));
}

// The relayer sends one transaction at a time so nonces never collide.
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

async function send(functionName: "credit" | "withdrawFor", args: readonly unknown[]): Promise<Hash> {
  return serial(async () => {
    const wallet = relayer();
    const { request } = await publicClient.simulateContract({
      address: vaultAddress(),
      abi: vaultAbi,
      functionName,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      args: args as any,
      account: wallet.account,
    });
    const hash = await wallet.writeContract(request);
    const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 60_000 });
    if (receipt.status !== "success") throw new Error(`Transaction reverted: ${hash}`);
    return hash;
  });
}

export async function creditOnChain(worker: Address, amountMicro: bigint, submissionId: number, payNow: boolean) {
  const taskId = await taskIdFor(submissionId);
  return send("credit", [worker, toWei(amountMicro), taskId, payNow]);
}

export function withdrawForOnChain(worker: Address, amountMicro: bigint) {
  return send("withdrawFor", [worker, toWei(amountMicro)]);
}

export async function vaultBalanceOf(worker: Address): Promise<bigint> {
  const wei = await publicClient.readContract({
    address: vaultAddress(),
    abi: vaultAbi,
    functionName: "balanceOf",
    args: [worker],
  });
  return BigInt(fromWei(wei));
}

/** Native MON already sitting in the worker's wallet (instant payouts land here). */
export async function tokenBalanceOf(worker: Address): Promise<bigint> {
  return BigInt(fromWei(await publicClient.getBalance({ address: worker })));
}

export async function vaultStats() {
  const address = vaultAddress();
  const [available, liabilities, paused] = await Promise.all([
    publicClient.readContract({ address, abi: vaultAbi, functionName: "availableFunds" }),
    publicClient.readContract({ address, abi: vaultAbi, functionName: "totalLiabilities" }),
    publicClient.readContract({ address, abi: vaultAbi, functionName: "paused" }),
  ]);
  return { available: BigInt(fromWei(available)), liabilities: BigInt(fromWei(liabilities)), paused };
}

export const chainInfo = {
  chainId,
  vault: process.env.VAULT_ADDRESS ?? null,
  token: null as string | null,
  explorer: process.env.NEXT_PUBLIC_EXPLORER_URL ?? null,
};
