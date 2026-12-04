// Response shapes of the CoinGecko onchain API (JSON:API envelope).
// Verified 2026-12-03 against docs.coingecko.com and live responses.
// Amounts, prices and volumes arrive as decimal STRINGS: parse with decimal.js, never parseFloat.
// OHLCV rows are the exception: plain numbers, newest first.

export type DecStr = string;

export interface Resource<TType extends string, TAttr> {
  id: string;
  type: TType;
  attributes: TAttr;
  relationships?: Record<string, { data: { id: string; type: string } | { id: string; type: string }[] }>;
}

export interface Envelope<TData, TIncluded = unknown> {
  data: TData;
  included?: TIncluded[];
  meta?: { next_cursor?: string | null } & Record<string, unknown>;
}

export interface LaunchpadDetails {
  graduation_percentage: number | null;
  completed: boolean | null;
  completed_at: string | null;
  migrated_destination_pool_address: string | null;
}

export interface TokenAttributes {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  image_url: string | null;
  coingecko_coin_id: string | null;
  total_supply: DecStr | null;
  normalized_total_supply: DecStr | null;
  price_usd: DecStr | null;
  fdv_usd: DecStr | null;
  total_reserve_in_usd: DecStr | null;
  volume_usd: { h24: DecStr | null };
  market_cap_usd: DecStr | null;
  last_trade_timestamp?: string | null;
  launchpad_details?: LaunchpadDetails | null;
}

export interface TokenInfoAttributes {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  coingecko_coin_id: string | null;
  websites: string[];
  twitter_handle: string | null;
  telegram_handle: string | null;
  gt_score: number | null;
  gt_score_details: { pool: number; transaction: number; creation: number; info: number; holders: number } | null;
  gt_verified: boolean;
  holders: {
    count: number | null;
    // Solana buckets: top_10, 11_20, 21_40, rest (percent of total supply, as strings)
    distribution_percentage: Record<string, DecStr> | null;
    last_updated: string | null;
  } | null;
  mint_authority: string | null;
  freeze_authority: string | null;
  is_honeypot: boolean | string | null;
  developer_address: string | null;
  developer_holding_percentage: DecStr | null;
  launchpad_details?: LaunchpadDetails | null;
}

type Windows<T> = { m5: T; m15?: T; m30?: T; h1: T; h6: T; h24: T };

export interface PoolAttributes {
  address: string;
  name: string;
  pool_created_at: string | null;
  base_token_price_usd: DecStr | null;
  quote_token_price_usd: DecStr | null;
  fdv_usd: DecStr | null;
  market_cap_usd: DecStr | null;
  reserve_in_usd: DecStr | null;
  locked_liquidity_percentage?: DecStr | null;
  price_change_percentage: Windows<DecStr | null>;
  transactions: Windows<{ buys: number; sells: number; buyers: number; sellers: number; unique_traders?: number }>;
  volume_usd: Windows<DecStr | null>;
}

export interface TradeAttributes {
  block_number: number;
  block_timestamp: string;
  tx_hash: string;
  tx_from_address: string;
  kind: "buy" | "sell";
  from_token_address: string;
  to_token_address: string;
  from_token_amount: DecStr;
  to_token_amount: DecStr;
  price_from_in_usd: DecStr;
  price_to_in_usd: DecStr;
  price_from_in_currency_token: DecStr;
  price_to_in_currency_token: DecStr;
  volume_in_usd: DecStr;
  is_anomalous: boolean;
  // present on token trades and wallet trades only
  pool_address?: string;
  pool_dex?: string;
}

/** [unix seconds, open, high, low, close, volume_usd] */
export type OhlcvRow = [number, number, number, number, number, number];

export interface OhlcvAttributes {
  ohlcv_list: OhlcvRow[];
}

export interface TopHolder {
  rank: number;
  address: string;
  label: string | null;
  amount: DecStr;
  percentage: DecStr;
  value: DecStr;
  average_buy_price_usd?: DecStr | null;
  total_buy_count?: number | null;
  total_sell_count?: number | null;
  unrealized_pnl_usd?: DecStr | null;
  realized_pnl_usd?: DecStr | null;
  explorer_url?: string | null;
}

export interface TopHoldersAttributes {
  last_updated_at: string | null;
  holders: TopHolder[];
}

export interface HoldersChartAttributes {
  /** [timestamp string, holder count] */
  token_holders_list: [string, number][];
}

export interface TopTrader {
  address: string;
  name: string | null;
  label: string | null;
  type: string | null;
  realized_pnl_usd: DecStr | null;
  unrealized_pnl_usd: DecStr | null;
  token_balance: DecStr | null;
  average_buy_price_usd: DecStr | null;
  average_sell_price_usd: DecStr | null;
  total_buy_count: number;
  total_sell_count: number;
  total_buy_token_amount: DecStr | null;
  total_sell_token_amount: DecStr | null;
  total_buy_usd: DecStr | null;
  total_sell_usd: DecStr | null;
  explorer_url: string | null;
}

export interface TopTradersAttributes {
  traders: TopTrader[];
}

export interface LiquidityEventAttributes {
  block_number: number;
  block_timestamp: string;
  tx_hash: string;
  tx_from_address: string;
  kind: "add" | "remove";
  base_token_address: string;
  base_token_amount: DecStr;
  quote_token_address: string;
  quote_token_amount: DecStr;
  volume_in_usd: DecStr;
}

export type Token = Resource<"token", TokenAttributes>;
export type TokenInfo = Resource<"token", TokenInfoAttributes>;
export type Pool = Resource<"pool", PoolAttributes>;
export type Trade = Resource<"trade", TradeAttributes>;
export type LiquidityEvent = Resource<"liquidity_event", LiquidityEventAttributes>;

export interface MegafilterPoolAttributes {
  address: string;
  name: string;
  pool_created_at: string | null;
  base_token_price_usd: DecStr | null;
  fdv_usd: DecStr | null;
  market_cap_usd: DecStr | null;
  reserve_in_usd: DecStr | null;
  volume_usd: Windows<DecStr | null>;
  price_change_percentage: Windows<DecStr | null>;
  transactions: Windows<{ buys: number; sells: number; buyers: number; sellers: number }>;
}

export type MegafilterPool = Resource<"pool", MegafilterPoolAttributes>;
export type IncludedToken = Resource<"token", { address: string; name: string; symbol: string; image_url: string | null }>;
