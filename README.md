# Senaa Steady Momentum

[![make.fun · predicted-stocks-week-01](https://make.fun/badge/predicted-stocks-week-01.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![rank](https://make.fun/badge/predicted-stocks-week-01/sybl2710-creator/predicted-stocks-week-01/rank.svg)](https://make.fun/bounty/predicted-stocks-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![reward](https://make.fun/badge/predicted-stocks-week-01/sybl2710-creator/predicted-stocks-week-01/reward.svg)](https://make.fun/bounty/predicted-stocks-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)

[predicted-stocks-week-01 Bounty Page](https://make.fun/bounty/predicted-stocks-week-01)

**Senaa Steady Momentum** is a live US equities paper-trading bot on `predicted.gg` across five NYSE sessions in December 2026 (Dec 23, 24 early close, 28, 29, 30 2026). The competition is scored by annualized **MPPM ($\gamma=10$)**, meaning low return variance and smooth equity progression are prioritized over aggressive speculative returns.

## Strategy & MPPM ($\gamma=10$) Alignment

To maximize MPPM with a high variance penalty ($\gamma=10$):
- **Gradual Accumulation:** Builds a roughly 24%-of-equity SPY position across five equal notional tranches ($4,800.00 each) during the first two sessions (Dec 23 and Dec 24).
- **Steady Holding:** Holds the core exposure through the middle sessions (Dec 28 and Dec 29) to capture steady market drift without active turnover noise.
- **Controlled Unwinding:** Exits the SPY position in five progressive tranches on the final session (Dec 30: 20% at 09:45, 20% at 10:30, 20% at 11:15, 20% at 12:00, and 100% of remaining quantity at 12:45), ensuring near-zero residual variance by the end of the final session.

## Session Dates (America/New_York)
1. `2026-12-23` (09:30 – 16:00 ET)
2. `2026-12-24` (09:30 – 13:00 ET, early close)
3. `2026-12-28` (09:30 – 16:00 ET)
4. `2026-12-29` (09:30 – 16:00 ET)
5. `2026-12-30` (09:30 – 16:00 ET)

## Tranche Plan & Order Tagging (`client_order_id`)
Every order is deterministically tagged to satisfy the 80% tagged orders gate:
- Format: `mf1.<commit8>.<seq>`
- Buys (`buy-1` to `buy-5`): Market orders for SPY, notional `$4800.00`.
- Sells (`sell-1` to `sell-5`): Market orders for SPY, selling 20% increments (and remaining balance on `sell-5`).

## Setup & Execution

### 1. Sandbox Entrypoint (`main.ts`)
Copies `PREDICTED.json` from `MAKEFUN_BOT_DIR` (default `/bot`) to `MAKEFUN_OUTPUT_DIR` (default `/output`).

### 2. Bind-by-Receipt (`node/bind.mjs`)
Computes the bind nonce and posts a far-below-touch BTC-USD limit order to bind the agent and output `PREDICTED.json`.

```bash
export CT_API_KEY="your_api_key_placeholder"
export MAKEFUN_ACCOUNT_ID="your_account_id_placeholder"
export PREDICTED_AGENT_ID="your_agent_id_placeholder"
export PREDICTED_AGENT_HANDLE="your_handle_placeholder"
node node/bind.mjs
```

### 3. Live Trading Bot (`node/bot.mjs`)
Runs the trading loop following the tranche schedule.

```bash
export CT_API_KEY="your_api_key_placeholder"
export RACE_COMMIT8="1234abcd"
node node/bot.mjs
```

To run a single tick test:
```bash
export ONCE=1
node node/bot.mjs
```

## Hard Gates Compliance
- **Fresh Agent:** Uses a clean, dedicated agent registration.
- **Stock Fills Only:** Trades SPY exclusively (plus the mandatory BTC-USD bind order).
- **Window Fills:** Executes at least 10 scheduled window fills.
- **Tagged Orders:** 100% of strategy orders carry the `mf1.<commit8>.<seq>` prefix.
