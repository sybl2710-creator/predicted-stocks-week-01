import * as fs from 'node:fs';
import * as path from 'node:path';

const botDir = process.env.MAKEFUN_BOT_DIR || '/bot';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const srcPath = path.join(botDir, 'PREDICTED.json');
const destPath = path.join(outputDir, 'PREDICTED.json');

try {
  fs.mkdirSync(outputDir, { recursive: true });
  fs.copyFileSync(srcPath, destPath);
} catch (err: any) {
  console.error(err?.message || err);
  process.exit(1);
}
