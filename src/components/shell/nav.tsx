"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { counts } from "@/lib/alerts/model";
import { useAlerts } from "@/lib/alerts/store";

export const NAV = [
  { href: "/", label: "Overview" },
  { href: "/alerts", label: "Alerts" },
  { href: "/cases", label: "Cases" },
  { href: "/screen", label: "Screener" },
  { href: "/study", label: "Study" },
  { href: "/token", label: "Tokens" },
  { href: "/wallet", label: "Wallets" },
  { href: "/rules", label: "Rules" },
  { href: "/reports", label: "Reports" },
] as const;

/** Alerts still waiting for a first look. */
function useNewAlerts(): number {
  return counts(useAlerts().alerts).new;
}

function Badge({ n }: { n: number }) {
  return n > 0 ? (
    <span aria-label={`${n} new`} className="ml-auto rounded-full bg-red-600 px-1.5 py-px text-[10px] font-semibold text-white">
      {n}
    </span>
  ) : null;
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar() {
  const pathname = usePathname();
  const fresh = useNewAlerts();
  return (
    <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col bg-slate-900 text-slate-300 md:flex">
      <Link href="/" className="flex items-center gap-2.5 px-5 py-5 text-white">
        <span aria-hidden className="inline-block h-7 w-7 rounded-full border-2 border-teal-400 bg-teal-700" />
        <span className="text-sm leading-tight font-semibold">
          Long-tail
          <br />
          Surveillance
        </span>
      </Link>
      <nav aria-label="Main" className="mt-2 flex flex-col">
        {NAV.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center border-l-4 px-5 py-2.5 text-sm ${active ? "border-teal-400 bg-slate-800 font-semibold text-white" : "border-transparent hover:bg-slate-800/60 hover:text-white"}`}
            >
              {item.label}
              {item.href === "/alerts" ? <Badge n={fresh} /> : null}
            </Link>
          );
        })}
      </nav>
      <p className="mt-auto px-5 py-4 text-[11px] leading-snug text-slate-500">
        Risk signals, not findings. Read-only on chain: nothing is signed. Alerts stay in this browser.
      </p>
    </aside>
  );
}

/** Horizontal nav for small screens, where the sidebar is hidden. */
export function MobileNav() {
  const pathname = usePathname();
  const fresh = useNewAlerts();
  return (
    <nav aria-label="Main" className="flex gap-1 overflow-x-auto border-b border-zinc-200 px-3 py-2 md:hidden dark:border-zinc-800">
      {NAV.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={`flex items-center gap-1 rounded-md px-3 py-1.5 text-sm whitespace-nowrap ${isActive(pathname, item.href) ? "bg-slate-900 text-white" : "text-zinc-600 dark:text-zinc-400"}`}
        >
          {item.label}
          {item.href === "/alerts" ? <Badge n={fresh} /> : null}
        </Link>
      ))}
    </nav>
  );
}
