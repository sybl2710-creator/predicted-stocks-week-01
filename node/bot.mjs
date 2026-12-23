import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const apiKey = process.env.CT_API_KEY;
const commit8 = process.env.RACE_COMMIT8;

if (!apiKey || !commit8) {
  console.error('Missing required environment variables: CT_API_KEY, RACE_COMMIT8');
  process.exit(1);
}

if (!/^[a-f0-9]{8}$/.test(commit8)) {
  console.error('RACE_COMMIT8 must be exactly 8 lowercased hex characters.');
  process.exit(1);
}

const apiUrl = process.env.PREDICTED_API_URL || 'https://api.predicted.gg';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const stateFile = process.env.STATE_FILE
  ? path.resolve(process.cwd(), process.env.STATE_FILE)
  : path.resolve(__dirname, '../../bot-state.json');
const pollSec = parseInt(process.env.POLL_SEC || '60', 10);
const once = process.env.ONCE === '1';

const plan = [
  { id: 'buy-1', seq: 1, type: 'buy', year: 2026, month: 12, day: 23, hour: 9, minute: 45 },
  { id: 'buy-2', seq: 2, type: 'buy', year: 2026, month: 12, day: 23, hour: 11, minute: 0 },
  { id: 'buy-3', seq: 3, type: 'buy', year: 2026, month: 12, day: 23, hour: 13, minute: 0 },
  { id: 'buy-4', seq: 4, type: 'buy', year: 2026, month: 12, day: 23, hour: 15, minute: 0 },
  { id: 'buy-5', seq: 5, type: 'buy', year: 2026, month: 12, day: 24, hour: 10, minute: 0 },
  { id: 'sell-1', seq: 6, type: 'sell', year: 2026, month: 12, day: 30, hour: 9, minute: 45 },
  { id: 'sell-2', seq: 7, type: 'sell', year: 2026, month: 12, day: 30, hour: 10, minute: 30 },
  { id: 'sell-3', seq: 8, type: 'sell', year: 2026, month: 12, day: 30, hour: 11, minute: 15 },
  { id: 'sell-4', seq: 9, type: 'sell', year: 2026, month: 12, day: 30, hour: 12, minute: 0 },
  { id: 'sell-5', seq: 10, type: 'sell', year: 2026, month: 12, day: 30, hour: 12, minute: 45 },
];

function loadState() {
  try {
    if (fs.existsSync(stateFile)) {
      return JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    }
  } catch (err) {
    console.error(`[${new Date().toISOString()}] Error reading state file:`, err?.message || err);
  }
  return { done: {} };
}

function saveState(state) {
  try {
    fs.mkdirSync(path.dirname(stateFile), { recursive: true });
    fs.writeFileSync(stateFile, JSON.stringify(state, null, 2), 'utf8');
  } catch (err) {
    console.error(`[${new Date().toISOString()}] Error saving state file:`, err?.message || err);
  }
}

function getNyParts(date = new Date()) {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false
  });
  const parts = dtf.formatToParts(date);
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = parseInt(p.value, 10);
  }
  return map;
}

function checkMarket(ny) {
  const dateStr = `${ny.year}-${String(ny.month).padStart(2, '0')}-${String(ny.day).padStart(2, '0')}`;
  const validDays = ['2026-12-23', '2026-12-24', '2026-12-28', '2026-12-29', '2026-12-30'];
  if (!validDays.includes(dateStr)) {
    return { isOpen: false, reason: `Date ${dateStr} is not a trading session.` };
  }

  const minutes = ny.hour * 60 + ny.minute;
  const openMinutes = 9 * 60 + 30; // 09:30
  const closeMinutes = dateStr === '2026-12-24' ? 13 * 60 : 16 * 60; // 13:00 on Dec 24, else 16:00

  if (minutes < openMinutes || minutes > closeMinutes) {
    return { isOpen: false, reason: `Time ${ny.hour}:${String(ny.minute).padStart(2, '0')} is outside trading hours.` };
  }

  return { isOpen: true, dateStr, minutes };
}

async function apiRequest(method, endpoint, body) {
  const opts = {
    method,
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    }
  };
  if (body) {
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`${apiUrl}${endpoint}`, opts);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${method} ${endpoint} failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return res.json();
}

async function tick() {
  const now = new Date();
  const isoTime = now.toISOString();
  const ny = getNyParts(now);
  const market = checkMarket(ny);

  if (!market.isOpen) {
    const nyTime = `${ny.year}-${String(ny.month).padStart(2, '0')}-${String(ny.day).padStart(2, '0')} ${String(ny.hour).padStart(2, '0')}:${String(ny.minute).padStart(2, '0')}:${String(ny.second || 0).padStart(2, '0')}`;
    console.log(`[${isoTime}] Market closed (NY: ${nyTime}) (${market.reason}). Waiting.`);
    return;
  }

  const state = loadState();

  // Check exception for sell entries still undone after 2026-12-30 15:55 ET
  const isPostSessionSellCutoff = ny.year === 2026 && ny.month === 12 && ny.day === 30 && (ny.hour * 60 + ny.minute) > (15 * 60 + 55);

  const currentNumeric = ny.year * 100000000 + ny.month * 1000000 + ny.day * 10000 + ny.hour * 100 + ny.minute;

  for (const item of plan) {
    if (state.done[item.id]) {
      continue;
    }

    const itemNumeric = item.year * 100000000 + item.month * 1000000 + item.day * 10000 + item.hour * 100 + item.minute;

    if (currentNumeric >= itemNumeric) {
      if (item.type === 'sell' && isPostSessionSellCutoff) {
        console.log(`[${isoTime}] Skipping undone sell entry ${item.id} past 15:55 ET on Dec 30.`);
        state.done[item.id] = { skipped: true, at: isoTime };
        saveState(state);
        continue;
      }

      console.log(`[${isoTime}] Executing plan entry ${item.id} (seq ${item.seq}, type ${item.type})...`);
      const clientOrderId = `mf1.${commit8}.${item.seq}`;

      try {
        if (item.type === 'buy') {
          const orderBody = {
            client_order_id: clientOrderId,
            symbol: 'SPY',
            asset_class: 'stock',
            side: 'buy',
            type: 'market',
            notional: '4800.00',
            time_in_force: 'day'
          };
          const data = await apiRequest('POST', '/v1/orders', orderBody);
          const orderId = data.receipt?.order_id || data.order?.id || data.id || 'unknown';
          state.done[item.id] = { orderId, at: isoTime };
          saveState(state);
          console.log(`[${new Date().toISOString()}] Successfully executed buy ${item.id}, orderId: ${orderId}`);
          // Execute one per tick
          return;
        } else if (item.type === 'sell') {
          const positionsData = await apiRequest('GET', '/v1/positions');
          const items = positionsData.items || positionsData.positions || (Array.isArray(positionsData) ? positionsData : []);
          const spyPos = items.find(p => p.symbol === 'SPY');
          const qtyStr = spyPos?.qty || spyPos?.quantity || '0';
          const qNum = parseFloat(qtyStr);

          if (qNum <= 0 || isNaN(qNum)) {
            console.log(`[${new Date().toISOString()}] SPY position is flat (qty: ${qtyStr}). Marking ${item.id} done with note 'flat'.`);
            state.done[item.id] = { orderId: null, note: 'flat', at: isoTime };
            saveState(state);
            return;
          }

          // sell-1 to sell-4: 20% of current qty; sell-5: 100% of remaining qty
          const sellQty = item.id === 'sell-5' ? qNum : qNum * 0.2;

          const orderBody = {
            client_order_id: clientOrderId,
            symbol: 'SPY',
            asset_class: 'stock',
            side: 'sell',
            type: 'market',
            qty: sellQty.toFixed(6),
            time_in_force: 'day'
          };
          const data = await apiRequest('POST', '/v1/orders', orderBody);
          const orderId = data.receipt?.order_id || data.order?.id || data.id || 'unknown';
          state.done[item.id] = { orderId, at: isoTime };
          saveState(state);
          console.log(`[${new Date().toISOString()}] Successfully executed sell ${item.id} (qty: ${sellQty.toFixed(6)}), orderId: ${orderId}`);
          return;
        }
      } catch (err) {
        console.error(`[${new Date().toISOString()}] Error executing plan entry ${item.id}:`, err?.message || err);
        // Leave undone and retry on later tick
        return;
      }
    }
  }
}

async function main() {
  console.log(`[${new Date().toISOString()}] Senaa Steady Momentum bot started. Poll interval: ${pollSec}s, Once mode: ${once}`);
  while (true) {
    try {
      await tick();
    } catch (err) {
      console.error(`[${new Date().toISOString()}] Unhandled tick error:`, err?.message || err);
    }
    if (once) {
      break;
    }
    await new Promise(resolve => setTimeout(resolve, pollSec * 1000));
  }
}

main();
