"use client";

import type { EIP1193Provider } from "viem";

export type InjectedProvider = EIP1193Provider & {
  isMetaMask?: boolean;
  isRabby?: boolean;
  isBraveWallet?: boolean;
  isCoinbaseWallet?: boolean;
  isBackpack?: boolean;
  providers?: InjectedProvider[];
};

declare global {
  interface Window {
    ethereum?: InjectedProvider;
  }
}

const METAMASK_RDNS = new Set(["io.metamask", "io.metamask.flask"]);

type AnnounceDetail = {
  info?: { rdns?: string };
  provider?: InjectedProvider;
};

function isImpersonator(provider: InjectedProvider) {
  return Boolean(provider.isRabby || provider.isBraveWallet || provider.isCoinbaseWallet || provider.isBackpack);
}

function legacyMetaMask(): InjectedProvider | null {
  const eth = window.ethereum;
  if (!eth) return null;
  const list = eth.providers?.length ? eth.providers : [eth];
  return list.find((provider) => provider.isMetaMask && !isImpersonator(provider)) ?? null;
}

function chainParams(chainId: number) {
  if (chainId === 10143) {
    return {
      chainId: "0x279f",
      chainName: "Monad Testnet",
      rpcUrls: ["https://testnet-rpc.monad.xyz"],
      nativeCurrency: { name: "MON", symbol: "MON", decimals: 18 },
      blockExplorerUrls: ["https://testnet.monadexplorer.com"],
    };
  }
  if (chainId === 143) {
    return {
      chainId: "0x8f",
      chainName: "Monad",
      rpcUrls: ["https://rpc.monad.xyz"],
      nativeCurrency: { name: "MON", symbol: "MON", decimals: 18 },
    };
  }
  return {
    chainId: `0x${chainId.toString(16)}`,
    chainName: chainId === 31337 ? "Anvil Local" : `Chain ${chainId}`,
    rpcUrls: ["http://127.0.0.1:8545"],
    nativeCurrency: { name: "MON", symbol: "MON", decimals: 18 },
  };
}

/** Switch MetaMask to the app chain, adding the network first if needed. */
export async function ensureAppChain(chainId: number): Promise<InjectedProvider> {
  const eth = await detectMetaMask();
  if (!eth) throw new Error("MetaMask was not found in this browser.");
  const hexId = `0x${chainId.toString(16)}`;
  try {
    await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexId }] });
  } catch (e) {
    const code = (e as { code?: number }).code;
    if (code !== 4902) throw e;
    await eth.request({ method: "wallet_addEthereumChain", params: [chainParams(chainId)] });
  }
  return eth;
}

/** Switch MetaMask to the payout chain so the native MON balance is visible. */
export async function showNativeBalance(chainId: number): Promise<void> {
  await ensureAppChain(chainId);
}

export type MetaMaskPayoutView = {
  chainId: number | null;
  account: string | null;
  balanceWei: bigint | null;
};

/** Read what MetaMask currently shows: selected network, account, and native balance. */
export async function readMetaMaskPayoutView(): Promise<MetaMaskPayoutView> {
  const eth = await detectMetaMask();
  if (!eth) throw new Error("MetaMask was not found in this browser.");
  const chainHex = (await eth.request({ method: "eth_chainId" })) as string;
  const accounts = ((await eth.request({ method: "eth_accounts" })) as string[]) ?? [];
  const account = accounts[0] ?? null;
  let balanceWei: bigint | null = null;
  if (account) {
    const raw = (await eth.request({
      method: "eth_getBalance",
      params: [account as `0x${string}`, "latest"],
    })) as string;
    balanceWei = BigInt(raw);
  }
  return { chainId: Number(chainHex), account, balanceWei };
}

/** Find the MetaMask extension, ignoring other injected wallets that share window.ethereum. */
export function detectMetaMask(): Promise<InjectedProvider | null> {
  if (typeof window === "undefined") return Promise.resolve(null);

  return new Promise((resolve) => {
    let found: InjectedProvider | null = null;
    const onAnnounce = (event: Event) => {
      const detail = (event as CustomEvent<AnnounceDetail>).detail;
      if (detail?.provider && detail.info?.rdns && METAMASK_RDNS.has(detail.info.rdns)) {
        found = detail.provider;
      }
    };
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    window.setTimeout(() => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      resolve(found ?? legacyMetaMask());
    }, 250);
  });
}
