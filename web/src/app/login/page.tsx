"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getAddress, toHex } from "viem";
import { createSiweMessage } from "viem/siwe";
import { Clock, ShieldCheck, UserCheck, Wallet } from "lucide-react";
import { api } from "@/lib/client";
import { detectMetaMask, ensureAppChain, type InjectedProvider } from "@/lib/metamask";
import { Button, ErrorNote, Logo } from "@/components/ui";

const features = [
  { icon: Clock, title: "Paid by the hour", text: "Every minute you task is tracked and billed at the project's hourly rate." },
  { icon: Wallet, title: "Paid the moment work is approved", text: "No weekly payout cycle. MON lands in your wallet within seconds." },
  { icon: UserCheck, title: "One person, one account", text: "Every contributor is verified once, so pay and quality stay fair." },
];

type Step = "idle" | "connecting" | "signing" | "verifying";

function MetaMaskIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path fill="#E17726" d="M36.3 3.3 22.1 13.8l2.6-6.2z" />
      <path fill="#E27625" d="m3.7 3.3 14 10.6-2.5-6.3zm26.1 24.6-3.7 5.7 8 2.2 2.3-7.8zm-29.5.1 2.3 7.8 8-2.2-3.7-5.7z" />
      <path fill="#E27625" d="m12.2 17.6-2.2 3.4 8 .4-.3-8.6zm15.6 0-5.6-4.9-.2 8.7 8-.4zM10.6 33.6l4.8-2.3-4.1-3.2zm14  -2.3 4.8 2.3-.7-5.5z" />
      <path fill="#D5BFB2" d="m29.4 33.6-4.8-2.3.4 3.1v1.3zm-18.8 0 4.4 4.4v-1.3l.4-3.1z" />
      <path fill="#233447" d="m15.1 25.6-4-1.2 2.8-1.3zm9.8 0 1.2-2.5 2.8 1.3z" />
      <path fill="#CC6228" d="m10.6 33.6.7-5.7-4.1.1zm18.1-5.7.7 5.7 3.4-5.6zM31.6 21l-8 .4.7 4.2 1.2-2.5 2.8 1.3zm-20.5 1.3 2.8-1.3 1.2 2.5.7-4.2-8-.4z" />
      <path fill="#E27525" d="m8.4 21 3.3 6.5-.1-3.2zm20 3.3-.1 3.2 3.3-6.5zM16.4 21.4l-.7 4.2.9 4.6.2-6.1zm7.2 0-.4 2.7.2 6.1.9-4.6z" />
      <path fill="#F5841F" d="m23.6 25.6-.9 4.6.6.4 4.1-3.2.1-3.2zm-12.5-1.4.1 3.2 4.1 3.2.6-.4-.9-4.6z" />
      <path fill="#C0AC9D" d="m23.7 38 .1-1.3-.4-.3h-6.8l-.4.3.1 1.3-4.4-4.4 1.5 1.3 3.1 2.1h6.9l3.1-2.1 1.5-1.3z" />
      <path fill="#161616" d="m24.6 31.3-.6-.4h-8l-.6.4-.4 3.1.4-.3h6.8l.4.3z" />
      <path fill="#763E1A" d="m36.9 14.5 1.2-5.8L36.3 3.3l-11.7 8.7 4.5 3.8 6.4 1.9 1.4-1.6-.6-.4 1-.9-.8-.6 1-.8zM1.9 8.7l1.2 5.8-.8.6 1 .8-.8.6 1 .9-.6.4 1.4 1.6 6.4-1.9 4.5-3.8L3.7 3.3z" />
      <path fill="#F5841F" d="m35.5 17.7-6.4-1.9 1.9 2.9-3.3 6.5 4.4-.1h6.5zm-26.4-1.9L2.7 17.7l-1.3 5.4H8l4.4.1-3.3-6.5zm14.5 9.8.4-6.1 1.2-3.3H15l1.2 3.3.4 6.1.2 2.7v6.1h6.8v-6.1z" />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("idle");
  const [reviewer, setReviewer] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMetaMask, setHasMetaMask] = useState(true);

  useEffect(() => {
    detectMetaMask().then((provider) => setHasMetaMask(Boolean(provider)));
  }, []);

  async function connect() {
    setError(null);
    const eth: InjectedProvider | null = await detectMetaMask();
    if (!eth) {
      setHasMetaMask(false);
      return;
    }
    try {
      setStep("connecting");
      // Always open MetaMask's account picker, even if this site is already connected.
      try {
        await eth.request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] });
      } catch (e) {
        // User cancelled: stop. Wallet doesn't support the method: fall back to eth_requestAccounts.
        if ((e as { code?: number }).code === 4001) throw e;
      }
      const [raw] = (await eth.request({ method: "eth_requestAccounts" })) as string[];
      if (!raw) throw new Error("No account was shared by MetaMask");
      const address = getAddress(raw);

      const { nonce, chainId } = await api<{ nonce: string; chainId: number }>("/api/auth/nonce");
      const message = createSiweMessage({
        address,
        chainId,
        domain: window.location.host,
        uri: window.location.origin,
        version: "1",
        nonce,
        statement: "Sign in to Monalyst. This signature is free and does not move any funds.",
        issuedAt: new Date(),
        expirationTime: new Date(Date.now() + 10 * 60 * 1000),
      });

      setStep("signing");
      const signature = (await eth.request({ method: "personal_sign", params: [toHex(message), address] })) as string;

      setStep("verifying");
      const r = await api<{ verified: boolean }>("/api/auth/verify", { body: { message, signature, reviewer } });
      await ensureAppChain(chainId).catch(() => undefined);
      router.push(r.verified ? "/" : "/verify");
      router.refresh();
    } catch (e) {
      const err = e as { code?: number; shortMessage?: string; message?: string };
      setError(err.code === 4001 ? "You cancelled the request in MetaMask." : (err.shortMessage ?? err.message ?? "Sign-in failed"));
      setStep("idle");
    }
  }

  const label: Record<Step, string> = {
    idle: "Sign in with MetaMask",
    connecting: "Waiting for MetaMask…",
    signing: "Sign the message in MetaMask…",
    verifying: "Verifying signature…",
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-[#E7EDF3] p-12 text-ink lg:flex lg:flex-col">
        <div className="flex items-center gap-2">
          <div className="grid size-8 place-items-center rounded-lg bg-ink text-white">
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 18V6l8 8 8-8v12" />
            </svg>
          </div>
          <span className="text-[17px] font-semibold tracking-tight">monalyst</span>
        </div>
        <div className="my-auto max-w-md">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">
            Train AI with your expertise.
            <br />
            <span className="text-brand">Get paid by the hour, instantly.</span>
          </h1>
          <p className="mt-4 text-ink/70">
            Review and improve AI model outputs at an hourly rate. Approved work settles in MON on Monad within
            seconds, not at the end of the week.
          </p>
          <ul className="mt-10 space-y-4 text-sm">
            {features.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/70">
                  <Icon className="size-4" />
                </div>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="text-ink/60">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="pointer-events-none absolute -bottom-32 -right-32 size-96 rounded-full bg-[#F1DCCD] blur-3xl" />
      </section>

      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="lg:hidden">
            <Logo />
          </div>
          <h2 className="mt-8 text-2xl font-semibold tracking-tight lg:mt-0">Sign in with MetaMask</h2>
          <p className="mt-1 text-sm text-muted">
            MetaMask is your account and where you get paid. New here? Connecting creates your account.
          </p>

          <div className="mt-8 space-y-4">
            <Button onClick={connect} loading={step !== "idle"} className="h-12 w-full text-[15px]">
              {step === "idle" && <MetaMaskIcon className="size-5" />}
              {label[step]}
            </Button>

            {!hasMetaMask && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                MetaMask was not found in this browser. Install{" "}
                <a href="https://metamask.io/download/" target="_blank" rel="noreferrer" className="font-medium underline">
                  MetaMask
                </a>
                , then reload this page.
              </div>
            )}

            <label className="flex items-center gap-2 text-sm text-muted">
              <input type="checkbox" checked={reviewer} onChange={(e) => setReviewer(e.target.checked)} className="accent-brand" />
              Sign in as a reviewer (demo only)
            </label>
            <ErrorNote>{error}</ErrorNote>
          </div>

          <div className="mt-8 flex gap-3 rounded-xl border border-line bg-white p-4 text-xs leading-relaxed text-muted">
            <ShieldCheck className="size-4 shrink-0 text-money" />
            <p>
              Signing in only asks MetaMask to sign a one-time message. It costs no gas and can&apos;t move funds. Each
              person may hold one account: you&apos;ll verify your identity once before your first task.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
