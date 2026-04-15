// macOS Keychain wrapper for Carlo's Claude API key.
// Stores/reads via the `security` CLI. No plaintext on disk.
//
// Service: "carlo-app"
// Account: "anthropic-api-key"

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const SERVICE = 'carlo-app';
const ACCOUNT = 'anthropic-api-key';

function isMac() {
  return process.platform === 'darwin';
}

export async function getApiKey() {
  if (!isMac()) return process.env.ANTHROPIC_API_KEY ?? null;
  try {
    const { stdout } = await execFileAsync('security', [
      'find-generic-password',
      '-s', SERVICE,
      '-a', ACCOUNT,
      '-w',
    ]);
    const key = stdout.trim();
    return key.length > 0 ? key : null;
  } catch (err) {
    // Item not found or access denied.
    return null;
  }
}

export async function setApiKey(key) {
  if (typeof key !== 'string' || key.length < 10) {
    throw new Error('invalid api key');
  }
  if (!isMac()) {
    throw new Error('keychain storage only supported on macOS');
  }
  // -U updates if exists, creates if not. -j is the comment (visible in Keychain Access).
  await execFileAsync('security', [
    'add-generic-password',
    '-s', SERVICE,
    '-a', ACCOUNT,
    '-w', key,
    '-j', 'Carlo — Claude API key',
    '-U',
  ]);
}

export async function deleteApiKey() {
  if (!isMac()) return;
  try {
    await execFileAsync('security', [
      'delete-generic-password',
      '-s', SERVICE,
      '-a', ACCOUNT,
    ]);
  } catch {
    // Nothing to delete.
  }
}
