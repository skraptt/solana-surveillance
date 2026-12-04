"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { isSolanaAddress } from "@/lib/solana/address";

export function ScanForm({
  examples = [],
  basePath = "/token",
  placeholder = "Solana token mint or pool address",
  button = "Scan",
  hint = "Paste a Solana token mint or pool address (base58, 32 to 44 characters).",
}: {
  examples?: { label: string; address: string }[];
  basePath?: "/token" | "/wallet";
  placeholder?: string;
  button?: string;
  hint?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function go(address: string) {
    const a = address.trim();
    if (!isSolanaAddress(a)) {
      setError(hint);
      return;
    }
    router.push(`${basePath}/${a}`);
  }

  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          go(value);
        }}
      >
        <label htmlFor={`address-${basePath}`} className="sr-only">
          {placeholder}
        </label>
        <input
          id={`address-${basePath}`}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          placeholder={placeholder}
          className="flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-2.5 font-mono text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:focus:border-zinc-100"
          autoComplete="off"
          spellCheck={false}
        />
        <button type="submit" className="rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900">
          {button}
        </button>
      </form>
      {error ? <p className="text-sm text-red-700 dark:text-red-400">{error}</p> : null}
      {examples.length > 0 ? (
        <p className="text-sm text-zinc-500">
          Try:{" "}
          {examples.map((e, i) => (
            <span key={e.address}>
              {i > 0 ? " · " : ""}
              <button type="button" className="underline" onClick={() => go(e.address)}>
                {e.label}
              </button>
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}
