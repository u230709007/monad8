"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, Fingerprint } from "lucide-react";
import { api, refreshAll, useData } from "@/lib/client";
import { Button, Card, ErrorNote, Spinner } from "@/components/ui";

type Linked = { subject: string; display_name: string | null; profile_url: string | null } | null;
type IdentityInfo = {
  identity: { provider: string; verified_at: string } | null;
  required: boolean;
  providers: string[];
  links: { orcid: Linked; github: Linked };
};

export default function VerifyPage() {
  const { data, reload } = useData<IdentityInfo>("/api/identity");
  const [loading, setLoading] = useState<"orcid" | "github" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const message = new URLSearchParams(window.location.search).get("error");
    if (message) {
      setError(message);
      window.history.replaceState(null, "", "/verify");
    }
  }, []);

  async function start(provider: "orcid" | "github") {
    setLoading(provider);
    setError(null);
    try {
      const { url } = await api<{ url: string }>(`/api/identity/${provider}`, { method: "POST" });
      window.location.assign(url);
    } catch (e) {
      setError((e as Error).message);
      setLoading(null);
    }
  }

  if (!data) return <Spinner />;

  return (
    <div className="max-w-xl space-y-6 animate-rise">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Verify your identity</h1>
        <p className="mt-1 text-sm text-muted">
          Connect ORCID to unlock paid tasks. GitHub is optional and can be added now or later.
        </p>
      </div>

      <Card className="p-6">
        <div className="flex items-center gap-2 font-semibold">
          <Fingerprint className="size-4" /> ORCID
          <span className="text-xs font-medium text-amber-700">Required</span>
        </div>
        {data.links.orcid ? (
          <div className="mt-3 flex items-start gap-3">
            <BadgeCheck className="size-5 shrink-0 text-money" />
            <div>
              <p className="font-medium">Connected</p>
              <p className="mt-1 text-sm text-muted">
                {data.links.orcid.display_name ?? data.links.orcid.subject} · {data.links.orcid.subject}
              </p>
            </div>
          </div>
        ) : data.providers.includes("orcid") ? (
          <>
            <p className="mt-2 text-sm text-muted">
              Sign in at ORCID and approve access. We store only your ORCID iD, which keeps one account per researcher.
            </p>
            <Button onClick={() => start("orcid")} loading={loading === "orcid"} className="mt-4">
              Connect ORCID <ArrowRight className="size-4" />
            </Button>
          </>
        ) : (
          <p className="mt-2 text-sm text-muted">ORCID verification isn&apos;t configured on this server yet.</p>
        )}
      </Card>

      <Card className="p-6">
        <div className="flex items-center gap-2 font-semibold">
          GitHub
          <span className="text-xs font-medium text-muted">Optional</span>
        </div>
        {data.links.github ? (
          <div className="mt-3 flex items-start gap-3">
            <BadgeCheck className="size-5 shrink-0 text-money" />
            <div>
              <p className="font-medium">Connected</p>
              <p className="mt-1 text-sm text-muted">@{data.links.github.display_name ?? data.links.github.subject}</p>
            </div>
          </div>
        ) : data.providers.includes("github") ? (
          <>
            <p className="mt-2 text-sm text-muted">Link GitHub if you want your contributor profile to show that account.</p>
            <Button variant="secondary" onClick={() => start("github")} loading={loading === "github"} className="mt-4">
              Connect GitHub <ArrowRight className="size-4" />
            </Button>
          </>
        ) : (
          <p className="mt-2 text-sm text-muted">GitHub linking isn&apos;t configured on this server yet.</p>
        )}
      </Card>

      <ErrorNote>{error}</ErrorNote>

      {data.identity && (
        <Link
          href="/projects"
          onClick={() => {
            reload();
            refreshAll();
          }}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-white hover:bg-ink/85"
        >
          Find a project <ArrowRight className="size-4" />
        </Link>
      )}
    </div>
  );
}
