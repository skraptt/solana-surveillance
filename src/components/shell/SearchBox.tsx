"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { SearchTarget } from "@/lib/search/resolve";

export function SearchBox() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Extract<SearchTarget, { kind: "unresolved" }> | null>(null);

  async function submit() {
    const query = q.trim();
    if (!query) return;
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch(`/api/resolve?q=${encodeURIComponent(query)}`);
      const t = (await res.json()) as SearchTarget;
      if (t.kind === "unresolved") setResult(t);
      else if (t.kind === "transaction") window.open(t.href, "_blank", "noopener,noreferrer");
      else {
        setQ("");
        router.push(t.href);
      }
    } catch (e) {
      setResult({ kind: "unresolved", message: `Search failed: ${(e as Error).message}`, options: [] });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative w-full max-w-xl">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label htmlFor="global-search" className="sr-only">
          Search a wallet, token, pool or transaction
        </label>
        <input
          id="global-search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setResult(null);
          }}
          placeholder={busy ? "Looking up on Solana…" : "Search wallet, token, pool or transaction…"}
          disabled={busy}
          autoComplete="off"
          spellCheck={false}
          className="w-full rounded-full border border-zinc-300 bg-zinc-50 px-4 py-2 font-mono text-sm outline-none placeholder:font-sans focus:border-teal-600 dark:border-zinc-700 dark:bg-zinc-900"
        />
      </form>
      {result ? (
        <div role="status" className="absolute top-full z-20 mt-1 w-full rounded-lg border border-zinc-200 bg-white p-3 text-sm shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
          <p className="text-zinc-700 dark:text-zinc-300">{result.message}</p>
          {result.options.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {result.options.map((o) => (
                <Link key={o.href} href={o.href} onClick={() => setResult(null)} className="rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-semibold dark:border-zinc-700">
                  {o.label}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
