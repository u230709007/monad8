"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, BadgeCheck, Fingerprint, ScanFace, TriangleAlert } from "lucide-react";
import { api, refreshAll, useData } from "@/lib/client";
import { Button, Card, ErrorNote, Spinner } from "@/components/ui";

type IdentityInfo = { identity: { provider: string; verified_at: string } | null; providers: string[] };

const countries = [
  ["TR", "Türkiye"],
  ["US", "United States"],
  ["GB", "United Kingdom"],
  ["DE", "Germany"],
  ["IN", "India"],
  ["BR", "Brazil"],
  ["NG", "Nigeria"],
  ["PH", "Philippines"],
] as const;

export default function VerifyPage() {
  const { data, reload } = useData<IdentityInfo>("/api/identity");
  const [country, setCountry] = useState("TR");
  const [doc, setDoc] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const checked = useRef(false);

  // Back from Didit: /verify?verificationSessionId=…  The status in the URL is ignored; the
  // server fetches the real decision.
  useEffect(() => {
    if (checked.current) return;
    const sessionId = new URLSearchParams(window.location.search).get("verificationSessionId");
    if (!sessionId) return;
    checked.current = true;
    window.history.replaceState(null, "", "/verify");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChecking(true);
    api<{ state: string; message?: string }>(`/api/identity/didit?session=${encodeURIComponent(sessionId)}`)
      .then((r) => {
        if (r.state === "approved") {
          reload();
          refreshAll();
        } else setNotice(r.message ?? null);
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setChecking(false));
  }, [reload]);

  async function startDidit() {
    setLoading(true);
    setError(null);
    try {
      const { url } = await api<{ url: string }>("/api/identity/didit", { method: "POST" });
      window.location.assign(url);
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    }
  }

  if (!data || checking)
    return checking ? (
      <div className="flex items-center gap-3 text-sm text-muted">
        <Spinner /> Checking your verification result…
      </div>
    ) : (
      <Spinner />
    );

  async function submit() {
    setLoading(true);
    setError(null);
    try {
      await api("/api/identity", { body: { country, documentNumber: doc } });
      reload();
      refreshAll();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-xl space-y-6 animate-rise">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Verify your identity</h1>
        <p className="mt-1 text-sm text-muted">
          Each person can hold one Monalyst account, whatever wallets they own. Verify once to unlock paid tasks.
        </p>
      </div>

      {data.identity ? (
        <Card className="p-6">
          <div className="flex items-start gap-3">
            <BadgeCheck className="size-6 shrink-0 text-money" />
            <div>
              <p className="font-semibold">You&apos;re verified</p>
              <p className="mt-1 text-sm text-muted">
                This account is linked to one verified person. Other wallets you own can&apos;t open a second account.
              </p>
              <Link
                href="/projects"
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-white hover:bg-ink/85"
              >
                Find a project <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        </Card>
      ) : data.providers.includes("didit") ? (
        <Card className="p-6">
          <div className="flex items-center gap-2 font-semibold">
            <ScanFace className="size-4" /> Identity check
          </div>
          <p className="mt-2 text-sm text-muted">
            Takes about two minutes, run by our verification partner Didit. You&apos;ll need:
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">
            <li>A valid government ID (ID card, passport or driver&apos;s licence)</li>
            <li>A camera for a quick selfie check</li>
          </ul>
          <p className="mt-3 text-xs text-muted">
            Monalyst keeps only a keyed hash of your document number to make sure each person has one account. Your
            documents and photos stay with Didit.
          </p>
          {notice && <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{notice}</p>}
          <div className="mt-3">
            <ErrorNote>{error}</ErrorNote>
          </div>
          <Button onClick={startDidit} loading={loading} className="mt-4">
            {notice ? "Continue verification" : "Start verification"} <ArrowRight className="size-4" />
          </Button>
        </Card>
      ) : data.providers.includes("demo") ? (
        <Card className="p-6">
          <div className="flex items-center gap-2 font-semibold">
            <Fingerprint className="size-4" /> Identity check
          </div>
          <div className="mt-3 flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
            <TriangleAlert className="size-4 shrink-0" />
            <p>
              Demo verifier for local testing. Do not enter a real ID number: type any made-up value. In production this
              step is a KYC or proof-of-personhood check run by a verification provider.
            </p>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-[10rem_1fr]">
            <label className="block">
              <span className="text-sm font-medium">Country</span>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-brand"
              >
                {countries.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-medium">Document number (test value)</span>
              <input
                value={doc}
                onChange={(e) => setDoc(e.target.value)}
                placeholder="e.g. TEST12345"
                spellCheck={false}
                className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3 font-mono text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
              />
            </label>
          </div>
          <p className="mt-3 text-xs text-muted">
            We store only a keyed hash of the result, never the number itself. The same person can&apos;t be verified on
            two accounts.
          </p>
          <div className="mt-3">
            <ErrorNote>{error}</ErrorNote>
          </div>
          <Button onClick={submit} loading={loading} disabled={doc.trim().length < 5} className="mt-4">
            Verify
          </Button>
        </Card>
      ) : (
        <Card className="p-6 text-sm text-muted">
          Identity verification isn&apos;t configured on this server yet. Contact the Monalyst team.
        </Card>
      )}
    </div>
  );
}
