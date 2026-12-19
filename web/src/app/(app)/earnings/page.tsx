"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowDownToLine, CheckCircle2, RotateCcw, Zap } from "lucide-react";
import { api, refreshAll, useData, type LedgerEntry, type Me } from "@/lib/client";
import { formatDuration, formatMon, MIN_WITHDRAWAL, parseMon, shortAddress } from "@/lib/money";
import { Badge, Button, Card, ErrorNote, Spinner, StatusBadge, TxLink, cx, timeAgo } from "@/components/ui";
import { DirectWithdraw } from "@/components/DirectWithdraw";
import { ShowInMetaMask } from "@/components/ShowInMetaMask";
import { networkName } from "@/components/Shell";

type Earnings = Me & {
  ledger: LedgerEntry[];
  submissions: { id: number; status: string; note: string | null; createdAt: string; project: string; amount: number; billed: number }[];
};

export default function EarningsPage() {
  const { data, reload } = useData<Earnings>("/api/earnings");
  const [tab, setTab] = useState<"ledger" | "submissions">("ledger");
  if (!data) return <Spinner />;
  const { summary, user, chain } = data;
  const failed = data.ledger.filter((l) => l.kind === "earning" && l.status === "failed").length;

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Earnings</h1>
        <p className="mt-1 text-sm text-muted">
          Payable balance is the MON this platform can still send. Instant payouts go to MetaMask when work is approved.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <WithdrawCard data={data} onDone={reload} />
        <PayoutModeCard user={user} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Mini label="Payable balance" text={`${formatMon(summary.payable)} MON`} />
        <Mini label="Lifetime earnings" text={`${formatMon(summary.lifetime)} MON`} />
        <Mini label="In review" text={`${formatMon(summary.pendingReview)} MON`} />
        <Mini label="Time this week" text={formatDuration(Math.round(summary.hoursWeek * 3600))} />
      </div>

      {failed > 0 && <RetryBar count={failed} onDone={reload} />}

      <Card>
        <div className="flex gap-1 border-b border-line px-4 pt-3">
          {(
            [
              ["ledger", "Payouts"],
              ["submissions", "Submissions"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={cx(
                "-mb-px border-b-2 px-3 pb-3 text-sm font-medium",
                tab === k ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "ledger" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Description</th>
                  <th className="px-4 py-3 font-medium">Time</th>
                  <th className="px-4 py-3 font-medium">Destination</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Transaction</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.ledger.map((l) => (
                  <tr key={l.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 text-muted">{timeAgo(l.createdAt)}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{l.kind === "earning" ? l.project : "Withdrawal to wallet"}</p>
                      <p className="text-xs text-muted">{describe(l)}</p>
                      {l.error && <p className="mt-1 max-w-sm text-xs text-red-600">{l.error}</p>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-muted">
                      {l.billed != null ? formatDuration(l.billed) : "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">
                      {l.kind === "earning" && !l.paidOut ? "Vault balance" : shortAddress(l.wallet)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={l.status} />
                    </td>
                    <td className="px-4 py-3">
                      <TxLink hash={l.txHash} explorer={chain.explorer} />
                    </td>
                    <td
                      className={cx(
                        "whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums",
                        l.kind === "earning" ? "text-money" : "text-ink",
                      )}
                    >
                      {l.kind === "earning" ? "+" : "−"}{formatMon(l.amount)} MON
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.ledger.length === 0 && <p className="py-12 text-center text-sm text-muted">No activity yet.</p>}
          </div>
        ) : (
          <div className="divide-y divide-line">
            {data.submissions.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                <div>
                  <p className="font-medium">{s.project}</p>
                  <p className="text-xs text-muted">
                    #{s.id} · {timeAgo(s.createdAt)} · {formatDuration(s.billed)}
                    {s.note && ` · ${s.note}`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="tabular-nums text-muted">{formatMon(s.amount)} MON</span>
                  <StatusBadge status={s.status} />
                </div>
              </div>
            ))}
            {data.submissions.length === 0 && <p className="py-12 text-center text-sm text-muted">No submissions yet.</p>}
          </div>
        )}
      </Card>
    </div>
  );
}

function describe(l: LedgerEntry): string {
  if (l.kind === "earning") return l.paidOut ? "Hourly pay · sent straight to wallet" : "Hourly pay · added to vault balance";
  if (l.trigger === "auto") return "Auto-withdrawal (threshold reached)";
  if (l.trigger === "wallet_change") return "Wallet change: sent to previous wallet";
  return "Manual withdrawal";
}

function WithdrawCard({ data, onDone }: { data: Earnings; onDone: () => void }) {
  const { summary, user, chain } = data;
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ hash: string; amount: number } | null>(null);
  const parsed = parseMon(amount);
  const tooMuch = parsed !== null && parsed > summary.withdrawable;
  const tooSmall = parsed !== null && parsed > 0 && parsed < MIN_WITHDRAWAL;

  async function submit() {
    setLoading(true);
    setError(null);
    setDone(null);
    try {
      const r = await api<{ txHash: string; amount: number }>("/api/withdraw", { body: { amount } });
      setDone({ hash: r.txHash, amount: r.amount });
      setAmount("");
      onDone();
      refreshAll();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="p-6 lg:col-span-3">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted">Payable balance</p>
          <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">
            {formatMon(summary.payable)} MON
          </p>
          <p className="mt-2 text-sm text-muted">
            {user.payoutMode === "instant"
              ? "Instant payouts go straight to MetaMask, so this stays at 0 after each approved task."
              : "This is the unpaid MON waiting to be sent to your wallet."}
          </p>
        </div>
        <Badge tone="brand">{networkName(chain.chainId)}</Badge>
      </div>
      {summary.processing > 0 && <p className="mt-2 text-xs text-muted">+{formatMon(summary.processing)} MON being written on-chain</p>}
      {summary.chainError && <p className="mt-2 text-xs text-red-600">{summary.chainError}</p>}

      {!user.walletAddress ? (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <Link href="/profile" className="font-medium underline">
            Add your payout wallet
          </Link>{" "}
          to withdraw.
        </div>
      ) : (
        <div className="mt-6">
          <div className="mb-5">
            <ShowInMetaMask chain={chain} wallet={user.walletAddress} />
          </div>
          {summary.withdrawable <= 0 ? (
            <p className="text-sm text-muted">
              Nothing left to pay from the vault.
              {user.payoutMode !== "instant" ? " Approved work will appear here until you withdraw." : ""}
            </p>
          ) : (
            <>
          <label className="text-sm font-medium">Amount to transfer to your wallet</label>
          <div className="mt-1.5 flex gap-2">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted">MON</span>
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className={cx(
                  "h-11 w-full rounded-xl border bg-white pl-7 pr-20 text-sm tabular-nums outline-none focus:ring-4",
                  tooMuch || tooSmall ? "border-red-300 focus:ring-red-100" : "border-line focus:border-brand focus:ring-brand/10",
                )}
              />
              <button
                onClick={() => setAmount((summary.withdrawable / 1e6).toFixed(6).replace(/\.?0+/, ""))}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg bg-canvas px-2 py-1 text-xs font-semibold text-muted hover:text-ink"
              >
                MAX
              </button>
            </div>
            <Button onClick={submit} loading={loading} disabled={!parsed || tooMuch || tooSmall} variant="success" className="h-11">
              <ArrowDownToLine className="size-4" /> Withdraw
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted">
            To <span className="font-mono">{shortAddress(user.walletAddress)}</span> · Minimum {formatMon(MIN_WITHDRAWAL)} MON · We cover
            the network fee
          </p>
          {tooMuch && <p className="mt-1 text-xs text-red-600">More than your balance.</p>}
          {tooSmall && <p className="mt-1 text-xs text-red-600">The minimum withdrawal is {formatMon(MIN_WITHDRAWAL)} MON.</p>}
          <div className="mt-3">
            <ErrorNote>{error}</ErrorNote>
          </div>
          {done && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#cfe5d9] bg-money-soft px-3 py-2 text-sm text-[#3a6f56]">
              <CheckCircle2 className="size-4" /> {formatMon(done.amount)} MON sent to your wallet
              <TxLink hash={done.hash} explorer={chain.explorer} />
            </div>
          )}
          <DirectWithdraw chain={chain} wallet={user.walletAddress} onDone={onDone} />
            </>
          )}
        </div>
      )}
    </Card>
  );
}

function PayoutModeCard({ user }: { user: Me["user"] }) {
  const [mode, setMode] = useState(user.payoutMode);
  const [threshold, setThreshold] = useState(String(user.payoutThreshold / 1e6));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await api("/api/settings", {
        method: "PUT",
        body: { payoutMode: mode, ...(mode === "threshold" ? { payoutThreshold: threshold } : {}) },
      });
      setSaved(true);
      refreshAll();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const options = [
    { k: "instant", title: "Instantly, every task", text: "Each approved task's pay goes straight to your wallet." },
    { k: "threshold", title: "Automatically at a threshold", text: "Your whole balance is sent once it reaches the amount you set." },
    { k: "manual", title: "I'll withdraw myself", text: "Earnings collect in the vault; withdraw any amount, any time." },
  ] as const;

  return (
    <Card className="p-6 lg:col-span-2">
      <h2 className="flex items-center gap-2 font-semibold">
        <Zap className="size-4 text-brand" /> Auto-withdraw
      </h2>
      <div className="mt-4 space-y-2">
        {options.map((o) => (
          <label
            key={o.k}
            className={cx(
              "flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors",
              mode === o.k ? "border-brand bg-brand-soft/40" : "border-line hover:bg-canvas",
            )}
          >
            <input type="radio" name="mode" checked={mode === o.k} onChange={() => setMode(o.k)} className="mt-1 accent-brand" />
            <div>
              <p className="text-sm font-medium">{o.title}</p>
              <p className="text-xs text-muted">{o.text}</p>
              {o.k === "threshold" && mode === "threshold" && (
                <div className="mt-2 flex items-center gap-2">
                  <input
                    value={threshold}
                    onChange={(e) => setThreshold(e.target.value)}
                    inputMode="decimal"
                    className="h-9 w-28 rounded-lg border border-line bg-white px-2 text-sm tabular-nums outline-none focus:border-brand"
                  />
                  <span className="text-xs text-muted">MON</span>
                </div>
              )}
            </div>
          </label>
        ))}
      </div>
      <div className="mt-3">
        <ErrorNote>{error}</ErrorNote>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Button onClick={save} loading={saving} variant="secondary">
          Save
        </Button>
        {saved && <span className="text-sm text-money">Saved</span>}
      </div>
    </Card>
  );
}

function RetryBar({ count, onDone }: { count: number; onDone: () => void }) {
  const [loading, setLoading] = useState(false);
  return (
    <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <span>
        {count} payout{count > 1 ? "s" : ""} couldn&apos;t be written on-chain.
      </span>
      <Button
        variant="danger"
        loading={loading}
        onClick={async () => {
          setLoading(true);
          await api("/api/earnings", { method: "POST" }).catch(() => undefined);
          setLoading(false);
          onDone();
          refreshAll();
        }}
      >
        <RotateCcw className="size-4" /> Retry
      </Button>
    </div>
  );
}

function Mini({ label, text }: { label: string; text: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{text}</p>
    </Card>
  );
}
