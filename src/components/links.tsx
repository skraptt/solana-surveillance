import { shortAddress, solscanAccount, solscanTx } from "@/lib/format";

const cls = "font-mono text-sky-700 underline decoration-sky-700/30 underline-offset-2 hover:decoration-sky-700 dark:text-sky-400 dark:decoration-sky-400/30";

export function AddressLink({ address }: { address: string }) {
  return (
    <a className={cls} href={solscanAccount(address)} target="_blank" rel="noopener noreferrer" title={address}>
      {shortAddress(address)}
    </a>
  );
}

export function TxLink({ signature }: { signature: string }) {
  return (
    <a className={cls} href={solscanTx(signature)} target="_blank" rel="noopener noreferrer" title={signature}>
      {signature.slice(0, 6)}…
    </a>
  );
}

export function CoinGeckoAttribution({ className = "" }: { className?: string }) {
  return (
    <span className={`text-xs text-zinc-500 ${className}`}>
      Powered by{" "}
      <a className="underline" href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">
        Coingecko API
      </a>
    </span>
  );
}
