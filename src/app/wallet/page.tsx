import { ConnectPhantom } from "@/components/ConnectPhantom";
import { ScanForm } from "@/components/ScanForm";

export default function WalletsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10 sm:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Check the tokens in a wallet</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Lists the SPL and Token-2022 balances of a wallet, priced with CoinGecko, so you can scan each one.
        </p>
      </header>
      <ConnectPhantom />
      <ScanForm basePath="/wallet" placeholder="Solana wallet address" button="List tokens" hint="Paste a Solana wallet address (base58, 32 to 44 characters)." />
    </main>
  );
}
