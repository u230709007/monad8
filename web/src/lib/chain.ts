import "server-only";
import { createPublicClient, http, type Address, type Hash } from "viem";
import { MonalystVault, monadChain, taskIdFrom } from "@monalyst/sdk";
import { installId } from "./db";
import { fromWei, toWei } from "./money";

const chainId = Number(process.env.CHAIN_ID ?? 31337);
const rpcUrl = process.env.RPC_URL ?? "http://127.0.0.1:8545";

export const chain = monadChain(chainId, rpcUrl);

export const publicClient = createPublicClient({ chain, transport: http(rpcUrl) });

export function chainConfigured(): boolean {
  return Boolean(process.env.VAULT_ADDRESS && process.env.RELAYER_PRIVATE_KEY);
}

function vaultAddress(): Address {
  const v = process.env.VAULT_ADDRESS;
  if (!v) throw new Error("VAULT_ADDRESS is not set");
  return v as Address;
}

let vaultClient: MonalystVault | null = null;

function vault(): MonalystVault {
  if (!vaultClient) {
    vaultClient = new MonalystVault({
      rpcUrl,
      chainId,
      vaultAddress: vaultAddress(),
      relayerPrivateKey: process.env.RELAYER_PRIVATE_KEY as `0x${string}` | undefined,
    });
  }
  return vaultClient;
}

/**
 * Stable on-chain id for a submission, so the vault can refuse paying it twice. Includes the
 * database's install id: submission ids restart after a DB reset and must not collide with
 * task ids the vault has already paid.
 */
export async function taskIdFor(submissionId: number | bigint): Promise<Hash> {
  return taskIdFrom("monalyst", `${await installId()}:submission:${submissionId}`);
}

export async function creditOnChain(worker: Address, amountMicro: bigint, submissionId: number, payNow: boolean) {
  const taskId = await taskIdFor(submissionId);
  return vault().credit({ worker, amountWei: toWei(amountMicro), taskId, payNow });
}

export function withdrawForOnChain(worker: Address, amountMicro: bigint) {
  return vault().withdrawFor(worker, toWei(amountMicro));
}

export async function vaultBalanceOf(worker: Address): Promise<bigint> {
  return BigInt(fromWei(await vault().balanceOf(worker)));
}

/** Native MON already sitting in the worker's wallet (instant payouts land here). */
export async function tokenBalanceOf(worker: Address): Promise<bigint> {
  return BigInt(fromWei(await publicClient.getBalance({ address: worker })));
}

export async function vaultStats() {
  const stats = await vault().stats();
  return {
    available: BigInt(fromWei(stats.available)),
    liabilities: BigInt(fromWei(stats.liabilities)),
    paused: stats.paused,
  };
}

export const chainInfo = {
  chainId,
  vault: process.env.VAULT_ADDRESS ?? null,
  token: null as string | null,
  explorer: process.env.NEXT_PUBLIC_EXPLORER_URL ?? null,
};
