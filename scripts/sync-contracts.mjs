#!/usr/bin/env node
/**
 * Monadian Contract ABI & Address Sync Automation
 * 1. Mengekstrak ABI minimal ({ "abi": [...] }) dari contracts/out -> web/src/abi/*.json
 * 2. Jika --broadcast <path/to/run-latest.json> diberikan, otomatis memperbarui
 *    CONTRACT_ADDRESSES di web/src/abi/config.ts tanpa copy-paste manual.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
let broadcastPath = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--broadcast' && args[i + 1]) {
    broadcastPath = path.resolve(ROOT, args[i + 1]);
    i++;
  }
}

const CONTRACTS = ['MonadianCombat', 'MonadianVault', 'MonadianGame'];

console.log('==> Syncing minimal ABIs from contracts/out -> web/src/abi');
for (const name of CONTRACTS) {
  const src = path.join(ROOT, 'contracts', 'out', `${name}.sol`, `${name}.json`);
  const dst = path.join(ROOT, 'web', 'src', 'abi', `${name}.json`);
  if (!fs.existsSync(src)) {
    throw new Error(`Compiled artifact not found: ${src}. Run "forge build" first.`);
  }
  const artifact = JSON.parse(fs.readFileSync(src, 'utf8'));
  fs.writeFileSync(dst, JSON.stringify({ abi: artifact.abi }, null, 2) + '\n', 'utf8');
  console.log(`  [OK] ${path.relative(ROOT, dst)} (${artifact.abi.length} ABI entries)`);
}

if (broadcastPath) {
  if (!fs.existsSync(broadcastPath)) {
    throw new Error(`Broadcast file not found: ${broadcastPath}`);
  }
  const broadcast = JSON.parse(fs.readFileSync(broadcastPath, 'utf8'));
  const deployed = {};

  for (const tx of broadcast.transactions || []) {
    if (tx.transactionType === 'CREATE' && tx.contractName && tx.contractAddress) {
      deployed[tx.contractName] = tx.contractAddress;
    }
  }

  for (const name of CONTRACTS) {
    if (!deployed[name] || !/^0x[0-9a-fA-F]{40}$/.test(deployed[name])) {
      throw new Error(`Missing valid deployed address for ${name} in ${broadcastPath}`);
    }
  }

  const configFile = path.join(ROOT, 'web', 'src', 'abi', 'config.ts');
  let configSrc = fs.readFileSync(configFile, 'utf8');

  const blockRegex = /export const CONTRACT_ADDRESSES = \{[\s\S]*?\}(?:\s+as const)?;/;
  if (!blockRegex.test(configSrc)) {
    throw new Error(`Could not locate CONTRACT_ADDRESSES block in ${configFile}`);
  }

  const replacement = `export const CONTRACT_ADDRESSES = {
  // Live Monad Testnet (Chain ID 10143) - Hardened Contracts
  combat: env.VITE_COMBAT_ADDRESS || '${deployed.MonadianCombat}',
  vault: env.VITE_VAULT_ADDRESS || '${deployed.MonadianVault}',
  game: env.VITE_GAME_ADDRESS || '${deployed.MonadianGame}',
} as const;`;

  configSrc = configSrc.replace(blockRegex, replacement);
  fs.writeFileSync(configFile, configSrc, 'utf8');

  console.log('==> Updated web/src/abi/config.ts with newly deployed addresses:');
  console.log(`  combat: ${deployed.MonadianCombat}`);
  console.log(`  vault:  ${deployed.MonadianVault}`);
  console.log(`  game:   ${deployed.MonadianGame}`);
}
