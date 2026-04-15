// inbox writer — appends a dump entry to _system/inbox.md

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { VAULT_PATH } from './familyOS.js';

const INBOX_PATH = path.join(VAULT_PATH, '_system/inbox.md');

export async function appendToInbox(text, { user = 'max' } = {}) {
  if (typeof text !== 'string' || text.trim().length === 0) {
    throw new Error('empty dump');
  }

  const clean = text.trim();
  const name = user.charAt(0).toUpperCase() + user.slice(1);
  const now = new Date();
  const dateStr = now.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const timeStr = now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

  const entry = `\n---\n\n### Dump von ${name} — ${dateStr} ${timeStr}\n${clean}\n`;

  let existing = '';
  try {
    existing = await readFile(INBOX_PATH, 'utf8');
  } catch {
    existing = '# Inbox\n\n> Hier kommt alles rein, was euch einfällt.\n';
  }

  // Append at the end (after trimming trailing whitespace).
  const next = existing.replace(/\s+$/, '') + entry + '\n';
  await writeFile(INBOX_PATH, next, 'utf8');

  return { savedAt: now.toISOString(), length: clean.length };
}
