"use client";
import { useCallback, useEffect, useState } from "react";
import { Wallet } from "lucide-react";
import { readMetaMaskPayoutView, showNativeBalance, type MetaMaskPayoutView } from "@/lib/metamask";
import type { Me } from "@/lib/client";
import { shortAddress } from "@/lib/money";
import { Button, ErrorNote } from "./ui";
import { networkName } from "./Shell";

function sameAddress(a: string | null | undefined, b: string | null | undefined) {
  return Boolean(a && b && a.toLowerCase() === b.toLowerCase());
}

/** Switch MetaMask to the payout chain and report the balance MetaMask actually sees. */
export function ShowInMetaMask({ chain, wallet }: { chain: Me["chain"]; wallet?: string | null }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<MetaMaskPayoutView | null>(null);

  const refresh = useCallback(async () => {
    try {
      setView(await readMetaMaskPayoutView());
      setError(null);
    } catch (e) {
      setView(null);
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    const onChange = () => void refresh();
    const frame = window.requestAnimationFrame(onChange);
    window.addEventListener("focus", onChange);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("focus", onChange);
    };
  }, [refresh]);

  async function run() {
    setLoading(true);
    setError(null);
    try {
      await showNativeBalance(chain.chainId);
      await refresh();
    } catch (e) {
      const err = e as { code?: number; message?: string };
      setError(err.code === 4001 ? "You cancelled the request in MetaMask." : (err.message ?? "Could not update MetaMask"));
    } finally {
      setLoading(false);
    }
  }

  const onPayoutChain = view?.chainId === chain.chainId;
  const accountMatches = sameAddress(view?.account, wallet);
  const ready = Boolean(onPayoutChain && accountMatches);

  return (
    <div className="mt-4 space-y-3">
      <Button onClick={run} loading={loading} variant="secondary">
        <Wallet className="size-4" /> {ready ? "MetaMask is showing this MON" : "Show MON in MetaMask"}
      </Button>

      {view && (
        <div className="rounded-xl border border-line bg-white/70 px-3 py-2 text-xs text-ink/80">
          <p>
            MetaMask network: {view.chainId == null ? "unknown" : networkName(view.chainId)}
            {!onPayoutChain ? ` · switch to ${networkName(chain.chainId)}` : ""}
          </p>
          <p className="mt-1 font-mono">
            MetaMask account: {view.account ? shortAddress(view.account) : "not connected"}
            {wallet && view.account && !accountMatches ? ` · paid wallet is ${shortAddress(wallet)}` : ""}
          </p>
        </div>
      )}

      {view && !onPayoutChain && (
        <p className="text-xs text-amber-800">
          MetaMask is on another network, so this payout is hidden. Click the button and approve the switch to{" "}
          {networkName(chain.chainId)}.
        </p>
      )}
      {view && onPayoutChain && wallet && view.account && !accountMatches && (
        <p className="text-xs text-amber-800">
          MetaMask is showing a different account. Open the account that ends in {wallet.slice(-4)}.
        </p>
      )}
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
