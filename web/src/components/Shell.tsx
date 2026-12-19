"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LogOut, Menu, User, Wallet, X } from "lucide-react";
import { api, useData, type Me } from "@/lib/client";
import { formatMon } from "@/lib/money";
import { cx } from "./ui";

const nav = [
  { href: "/", label: "Home" },
  { href: "/projects", label: "Projects" },
  { href: "/evaluations", label: "Evaluations" },
  { href: "/earnings", label: "Earnings" },
  { href: "/profile", label: "Profile" },
];

export function networkName(chainId: number) {
  return chainId === 10143 ? "Monad Testnet" : chainId === 143 ? "Monad" : `Local chain (${chainId})`;
}

export function initials(name: string) {
  if (/^0x[0-9a-f]/i.test(name)) return name.slice(2, 4).toUpperCase();
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

/** Gradient-filled initials, used for the avatar in the header and on the home hero. */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-brand-soft font-semibold italic tracking-tight ring-1 ring-line"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      <span className="bg-gradient-to-br from-brand to-[#C49A86] bg-clip-text text-transparent">{initials(name)}</span>
    </span>
  );
}

export function Shell({ name, role, children }: { name: string; role: string; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { data } = useData<Me>("/api/me");
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const [mobile, setMobile] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const items = role === "reviewer" ? [...nav, { href: "/review", label: "Review" }] : nav;
  const home = path === "/";
  const bleed = home || path.startsWith("/timesheet");

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <div className={cx("min-h-screen", home && "bg-canvas")}>
      <header
        className={cx(
          "fixed inset-x-0 top-0 z-30 transition-colors duration-200",
          home && !scrolled ? "bg-transparent" : "border-b border-line bg-white/90 backdrop-blur",
        )}
      >
        <div className="mx-auto flex h-[72px] max-w-[1600px] items-center gap-6 px-6 lg:px-10">
          <Link href="/" className="text-[26px] font-bold tracking-tight text-ink">
            Monalyst
          </Link>

          <nav className="mx-auto hidden items-center gap-7 md:flex">
            {items.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={cx(
                  "text-[15px] transition-colors",
                  isActive(href) ? "font-semibold text-ink" : "text-ink/55 hover:text-ink",
                )}
              >
                {label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-3 md:ml-0">
            <Link
              href="/earnings"
              title={
                data?.summary.chainOk
                  ? `${networkName(data.chain.chainId)} · payable ${formatMon(data.summary.payable)} MON`
                  : (data?.summary.chainError ?? "")
              }
              className="hidden items-center gap-2 rounded-full bg-ink/5 py-1.5 pl-3 pr-1.5 text-sm text-ink/70 hover:bg-ink/10 sm:flex"
            >
              <Wallet className="size-4" />
              <span className="rounded-full bg-brand px-2.5 py-0.5 font-semibold text-white tabular-nums">
                {data ? `${formatMon(data.summary.payable)} MON` : "…"}
              </span>
            </Link>

            <div className="relative" ref={menuRef}>
              <button onClick={() => setMenu((m) => !m)} className="rounded-full" aria-label="Account menu">
                <Avatar name={name} size={44} />
              </button>
              {menu && (
                <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-white py-1 text-sm text-ink shadow-lg">
                  <div className="border-b border-line px-4 py-3">
                    <p className="truncate font-medium">{name}</p>
                    <p className="text-xs text-muted">{role === "reviewer" ? "Reviewer" : "Contributor"}</p>
                  </div>
                  <Link href="/profile" onClick={() => setMenu(false)} className="flex items-center gap-2 px-4 py-2.5 hover:bg-canvas">
                    <User className="size-4" /> Profile & wallet
                  </Link>
                  <button onClick={logout} className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-canvas">
                    <LogOut className="size-4" /> Sign out
                  </button>
                </div>
              )}
            </div>

            <button onClick={() => setMobile((m) => !m)} className="rounded-lg p-2 text-ink md:hidden" aria-label="Menu">
              {mobile ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        {mobile && (
          <nav className="flex flex-col border-t border-line bg-white px-6 py-2 md:hidden">
            {items.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMobile(false)}
                className={cx("py-2.5 text-[15px]", isActive(href) ? "font-semibold text-ink" : "text-ink/55")}
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
      </header>

      {bleed ? (
        <main>{children}</main>
      ) : (
        <main className="mx-auto w-full max-w-6xl px-6 pb-10 pt-[104px]">{children}</main>
      )}
    </div>
  );
}
