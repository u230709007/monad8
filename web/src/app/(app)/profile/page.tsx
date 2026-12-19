"use client";
import Link from "next/link";
import { useState } from "react";
import { BadgeCheck, CheckCircle2, Copy, Fingerprint, Wallet } from "lucide-react";
import { api, refreshAll, useData, type Me } from "@/lib/client";
import { formatMon } from "@/lib/money";
import { Badge, Button, Card, ErrorNote, Spinner } from "@/components/ui";
import { ShowInMetaMask } from "@/components/ShowInMetaMask";

export default function ProfilePage() {
  const { data } = useData<Me>("/api/me");
  if (!data) return <Spinner />;
  return <ProfileForm me={data} />;
}

function ProfileForm({ me }: { me: Me }) {
  const { user, summary, identity, identityRequired, links, chain } = me;
  const [name, setName] = useState(user.name);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await api("/api/settings", { method: "PUT", body: { displayName: name } });
      setSaved(true);
      refreshAll();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-6 animate-rise">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Profile</h1>
        <p className="mt-1 text-sm text-muted">Your account, payout wallet and verification.</p>
      </div>

      <Card className="p-6">
        <div className="flex items-center gap-4">
          <div className="grid size-12 place-items-center rounded-full bg-brand-soft text-lg font-semibold text-brand">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold">{user.name}</p>
            <p className="font-mono text-xs text-muted">{user.walletAddress}</p>
          </div>
          <div className="ml-auto flex gap-2">
            {identityRequired &&
              (identity ? (
                <Badge tone="green">
                  <BadgeCheck className="size-3" /> Verified
                </Badge>
              ) : (
                <Badge tone="amber">Not verified</Badge>
              ))}
            <Badge tone={user.role === "reviewer" ? "brand" : "gray"}>{user.role === "reviewer" ? "Reviewer" : "Contributor"}</Badge>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-3 gap-4 border-t border-line pt-5 text-sm">
          <div>
            <p className="text-muted">Submissions</p>
            <p className="mt-0.5 font-semibold">{summary.tasksDone}</p>
          </div>
          <div>
            <p className="text-muted">Lifetime earnings</p>
            <p className="mt-0.5 font-semibold">{formatMon(summary.lifetime)} MON</p>
          </div>
          <div>
            <p className="text-muted">Approval rate</p>
            <p className="mt-0.5 font-semibold">{summary.approvalRate === null ? "—" : `${Math.round(summary.approvalRate * 100)}%`}</p>
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="font-semibold">Display name</h2>
        <p className="mt-1 text-sm text-muted">Shown to reviewers and in your account. Your wallet stays your sign-in.</p>
        <div className="mt-4 flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            className="h-11 flex-1 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
          />
          <Button onClick={save} loading={saving} disabled={name.trim() === user.name} className="h-11">
            Save
          </Button>
        </div>
        {saved && (
          <p className="mt-2 inline-flex items-center gap-1 text-sm text-money">
            <CheckCircle2 className="size-4" /> Saved
          </p>
        )}
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="flex items-center gap-2 font-semibold">
          <Wallet className="size-4" /> Payout wallet
        </h2>
        <p className="mt-1 text-sm text-muted">
          You&apos;re paid in MON on Monad to the wallet you signed in with. Because you proved you own it when signing in,
          payouts can only ever go to this address.
        </p>
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-canvas px-3 py-2.5">
          <span className="flex-1 truncate font-mono text-sm">{user.walletAddress}</span>
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(user.walletAddress);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted hover:bg-white hover:text-ink"
          >
            <Copy className="size-3.5" /> {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="mt-3 text-sm text-muted">
          Payable balance {formatMon(summary.payable)} MON. Approved pay is sent to this wallet.
        </p>
        <ShowInMetaMask chain={chain} wallet={user.walletAddress} />
      </Card>

      <Card className="p-6">
        <h2 className="flex items-center gap-2 font-semibold">
          <Fingerprint className="size-4" /> Identity
        </h2>
        {identity ? (
          <p className="mt-1 text-sm text-muted">
            ORCID {links?.orcid?.subject} connected on{" "}
            {new Date(identity.verified_at.replace(" ", "T") + "Z").toLocaleDateString("en-US", { dateStyle: "medium" })}.
            One person, one account: other wallets you own can&apos;t open a second account.
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted">Connect ORCID once to unlock paid tasks. GitHub is optional.</p>
        )}
        <p className="mt-3 text-sm text-muted">
          GitHub: {links?.github ? `@${links.github.display_name ?? links.github.subject}` : "not connected"}
        </p>
        {(!identity || !links?.github) && (
          <Link
            href="/verify"
            className="mt-4 inline-flex h-10 items-center rounded-xl bg-ink px-4 text-sm font-medium text-white hover:bg-ink/85"
          >
            {identity ? "Connect GitHub" : "Verify identity"}
          </Link>
        )}
      </Card>
    </div>
  );
}
