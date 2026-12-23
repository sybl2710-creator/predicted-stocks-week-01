import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const apiKey = process.env.CT_API_KEY;
const accountId = process.env.MAKEFUN_ACCOUNT_ID;
const agentId = process.env.PREDICTED_AGENT_ID;
const agentHandle = process.env.PREDICTED_AGENT_HANDLE;

if (!apiKey || !accountId || !agentId || !agentHandle) {
  console.error('Missing required environment variables: CT_API_KEY, MAKEFUN_ACCOUNT_ID, PREDICTED_AGENT_ID, PREDICTED_AGENT_HANDLE');
  process.exit(1);
}

const apiUrl = process.env.PREDICTED_API_URL || 'https://api.predicted.gg';
const slug = process.env.COMPETITION_SLUG || 'predicted-stocks-week-01';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const predictedOut = process.env.PREDICTED_OUT
  ? path.resolve(process.cwd(), process.env.PREDICTED_OUT)
  : path.resolve(__dirname, '../PREDICTED.json');

const message = `makefun predicted bind v1\n${slug}\n${accountId}\n${agentId}`;
const hash = crypto.createHash('sha256').update(message, 'utf8').digest();

function base32Encode(buffer) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz234567';
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buffer.length; i++) {
    value = (value << 8) | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += alphabet[(value << (5 - bits)) & 31];
  }
  return output;
}

const b32 = base32Encode(hash);
const nonce = 'mf1:' + b32.slice(0, 40);

async function run() {
  try {
    const res = await fetch(`${apiUrl}/v1/orders`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        client_order_id: nonce,
        symbol: 'BTC-USD',
        asset_class: 'crypto',
        side: 'buy',
        type: 'limit',
        qty: '0.0001',
        limit_price: '1',
        time_in_force: 'gtc'
      })
    });

    if (!res.ok) {
      const bodyText = await res.text();
      console.error(`HTTP error ${res.status}: ${bodyText.slice(0, 300)}`);
      process.exit(1);
    }

    const data = await res.json();
    const outputData = {
      handle: agentHandle,
      order: data.order,
      receipt: data.receipt
    };

    fs.mkdirSync(path.dirname(predictedOut), { recursive: true });
    fs.writeFileSync(predictedOut, JSON.stringify(outputData, null, 2), 'utf8');

    console.log(`${agentHandle} ${nonce}`);
  } catch (err) {
    console.error(err?.message || err);
    process.exit(1);
  }
}

run();
