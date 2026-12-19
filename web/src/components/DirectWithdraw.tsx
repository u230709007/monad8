"use client";
import { useState } from "react";
import { createPublicClient, createWalletClient, custom, toHex, type Address } from "viem";
import { ShieldCheck } from "lucide-react";
import { vaultAbi } from "@/lib/abi";
import { detectMetaMask } from "@/lib/metamask";
import { parseMon, toWei } from "@/lib/money";
import type { Me } from "@/lib/client";
import { Button, ErrorNote } from "./ui";

/**
 * Trustless exit: the worker signs `withdraw` on the vault with MetaMask, without the
 * platform relayer. Needs MetaMask and a little MON for gas.
 */
export function DirectWithdraw({ chain, wallet, onDone }: { chain: Me["chain"]; wallet: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setError(null);
    setMsg(null);
    const eth = await detectMetaMask();
    if (!eth) return setError("MetaMask was not found in this browser.");
    if (!chain.vault) return setError("The vault address is not configured.");
    const micro = parseMon(amount);
    if (!micro) return setError("Enter a valid amount.");
    setLoading(true);
    try {
      const [account] = (await eth.request({ method: "eth_requestAccounts" })) as Address[];
      if (account.toLowerCase() !== wallet.toLowerCase())
        throw new Error("Connect the same wallet as your payout wallet in Profile.");
      await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: toHex(chain.chainId) }] });
      const client = createWalletClient({ account, transport: custom(eth) });
      const hash = await client.writeContract({
        address: chain.vault as Address,
        abi: vaultAbi,
        functionName: "withdraw",
        args: [toWei(micro)],
        chain: null,
      });
      setMsg("Transaction sent, waiting for confirmation…");
      await createPublicClient({ transport: custom(eth) }).waitForTransactionReceipt({ hash });
      setMsg(`Withdrawal complete: ${hash.slice(0, 10)}…`);
      setAmount("");
      onDone();
    } catch (e) {
      setError((e as { shortMessage?: string }).shortMessage ?? (e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink">
        <ShieldCheck className="size-3.5" /> Withdraw without us: sign directly against the contract
      </button>
    );

  return (
    <div className="mt-4 rounded-xl border border-line bg-canvas p-4">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <ShieldCheck className="size-4" /> Withdraw directly with your wallet
      </p>
      <p className="mt-1 text-xs text-muted">
        Your balance is recorded in the smart contract under your address. Even if Monalyst is offline you can withdraw
        here or straight from the contract. You pay the network fee (MON).
      </p>
      <div className="mt-3 flex gap-2">
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          placeholder="Amount"
          className="h-10 flex-1 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-brand"
        />
        <Button onClick={run} loading={loading} variant="secondary">
          Sign with MetaMask
        </Button>
      </div>
      {msg && <p className="mt-2 text-xs text-money">{msg}</p>}
      <div className="mt-2">
        <ErrorNote>{error}</ErrorNote>
      </div>
    </div>
  );
}
