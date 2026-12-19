"use client";
import { useCallback, useEffect, useState } from "react";

export async function api<T = unknown>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(url, {
    method: init?.method ?? (init?.body ? "POST" : "GET"),
    headers: init?.body ? { "content-type": "application/json" } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  // Full reload on purpose: drops all client state after the session ends.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  if (res.status === 401 && typeof window !== "undefined") window.location.href = "/login";
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

/** Tell every mounted useData hook (balance pill, pages) to reload. */
export function refreshAll() {
  window.dispatchEvent(new Event("ml:refresh"));
}

export function useData<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!url) return;
    try {
      setData(await api<T>(url));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const on = () => load();
    window.addEventListener("ml:refresh", on);
    return () => window.removeEventListener("ml:refresh", on);
  }, [load]);

  return { data, error, loading, reload: load };
}

// Shared response types
export type Me = {
  user: {
    id: number;
    name: string;
    role: "worker" | "reviewer";
    walletAddress: string;
    payoutMode: "instant" | "threshold" | "manual";
    payoutThreshold: number;
  };
  identity: { provider: string; verified_at: string } | null;
  identityRequired: boolean;
  links: {
    orcid: { provider: "orcid"; subject: string; display_name: string | null; profile_url: string | null; linked_at: string } | null;
    github: { provider: "github"; subject: string; display_name: string | null; profile_url: string | null; linked_at: string } | null;
  };
  summary: {
    withdrawable: number;
    payable: number;
    pendingReview: number;
    processing: number;
    sentToWallet: number;
    lifetime: number;
    today: number;
    week: number;
    hoursWeek: number;
    tasksDone: number;
    approvalRate: number | null;
    chainOk: boolean;
    chainError: string | null;
  };
  chain: { chainId: number; vault: string | null; token: string | null; explorer: string | null };
};

export type Project = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  taskType: "compare" | "classify" | "rate";
  hourlyRate: number;
  maxMinutes: number;
  reviewMode: "auto" | "manual";
  estMinutes: number;
  totalTasks: number;
  remaining: number;
  approved: number;
};

export type LedgerEntry = {
  id: number;
  kind: "earning" | "withdrawal";
  amount: number;
  status: "processing" | "confirmed" | "failed";
  txHash: string | null;
  error: string | null;
  paidOut: number;
  trigger: string | null;
  wallet: string;
  createdAt: string;
  project: string | null;
  billed: number | null;
};
