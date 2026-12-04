"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

// Phantom's injected provider. We only ask for the public key: no transaction or message is ever signed.
interface PhantomProvider {
  isPhantom?: boolean;
  connect(): Promise<{ publicKey: { toString(): string } }>;
}

function phantom(): PhantomProvider | null {
  const w = window as unknown as { phantom?: { solana?: PhantomProvider }; solana?: PhantomProvider };
  const p = w.phantom?.solana ?? w.solana;
  return p?.isPhantom ? p : null;
}

export function ConnectPhantom() {
  const router = useRouter();
  const [state, setState] = useState<"checking" | "ready" | "missing" | "connecting">("checking");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Phantom injects its provider shortly after load.
    const t = setTimeout(() => setState(phantom() ? "ready" : "missing"), 300);
    return () => clearTimeout(t);
  }, []);

  async function connect() {
    const p = phantom();
    if (!p) return setState("missing");
    setState("connecting");
    setError(null);
    try {
      const { publicKey } = await p.connect();
      router.push(`/wallet/${publicKey.toString()}`);
    } catch (e) {
      setState("ready");
      setError((e as Error).message || "Connection was rejected in Phantom.");
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={connect}
          disabled={state !== "ready"}
          className="rounded-lg bg-[#ab9ff2] px-5 py-2.5 text-sm font-semibold text-black hover:bg-[#9886e5] disabled:opacity-50"
        >
          {state === "connecting" ? "Waiting for Phantom…" : "Connect Phantom"}
        </button>
        <span className="text-sm text-zinc-500">to list the tokens you hold and scan them.</span>
      </div>
      {state === "missing" ? (
        <p className="text-sm text-zinc-500">
          Phantom is not installed in this browser.{" "}
          <a className="underline" href="https://phantom.com/download" target="_blank" rel="noopener noreferrer">
            Get Phantom
          </a>{" "}
          or paste a wallet address below.
        </p>
      ) : null}
      {error ? <p className="text-sm text-red-700 dark:text-red-400">{error}</p> : null}
      <p className="text-xs text-zinc-500">
        Read-only: the app asks Phantom for your public address and never for a signature. Your address is sent to this app&apos;s server
        and a Solana RPC to read balances; only token addresses go to CoinGecko.
      </p>
    </div>
  );
}
