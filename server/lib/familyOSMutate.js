// family os writer — mutations to aufgaben-zentral.md.
// kept separate from familyOS.js (readers) to make it easy to test in isolation.

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { VAULT_PATH } from './familyOS.js';

const AUFGABEN = '_system/aufgaben-zentral.md';

// ── pure core ────────────────────────────────────────────────────────

// Given raw file contents and a task title, return:
//   { next, removed }  — next file contents, and the moved task block
// or { next: raw, removed: null } if the task wasn't found.
export function moveTaskToErledigt(raw, title, now = new Date()) {
  const offeneHeader = '## Offene Aufgaben';
  const erledigteHeader = '## Erledigte Aufgaben';

  const oStart = raw.indexOf(offeneHeader);
  const eStart = raw.indexOf(erledigteHeader);
  if (oStart < 0 || eStart < 0) {
    throw new Error('aufgaben-zentral.md missing required section headers');
  }
  if (oStart > eStart) {
    throw new Error('unexpected section order');
  }

  const preamble = raw.slice(0, oStart);
  let offene = raw.slice(oStart, eStart);
  const erledigte = raw.slice(eStart);

  // We find the task by its `### <title>` line on a line of its own.
  const needle = `\n### ${title}\n`;
  const tIdx = offene.indexOf(needle);
  if (tIdx < 0) return { next: raw, removed: null };

  // Find end of task block: next `\n---\n` after tIdx, else end of offene.
  const sepIdx = offene.indexOf('\n---\n', tIdx + 1);
  let blockEnd;
  if (sepIdx >= 0) {
    blockEnd = sepIdx + 5; // consume trailing \n---\n
  } else {
    // Last task in section: remove to end AND drop the preceding \n---\n
    blockEnd = offene.length;
    const prevSep = offene.lastIndexOf('\n---\n', tIdx);
    if (prevSep >= 0) {
      const newOffene = offene.slice(0, prevSep + 1) + offene.slice(blockEnd);
      offene = newOffene;
      return assemble({ preamble, offene, erledigte, title, now, raw, taskBody: raw.slice(oStart + tIdx + 1, oStart + blockEnd) });
    }
  }

  const taskBody = offene.slice(tIdx + 1, sepIdx >= 0 ? sepIdx : blockEnd);
  const newOffene = offene.slice(0, tIdx) + offene.slice(blockEnd);

  return assemble({ preamble, offene: newOffene, erledigte, title, now, raw, taskBody });
}

function assemble({ preamble, offene, erledigte, title, now }) {
  const dateStr = now.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const entry =
    `### ✅ ${title}\n` +
    `- **Erledigt am:** ${dateStr}\n` +
    `- **Ergebnis:** –\n` +
    `\n---\n\n`;

  // Insert the new entry right after "## Erledigte Aufgaben\n\n"
  const headerEndRel = erledigte.indexOf('\n\n');
  if (headerEndRel < 0) throw new Error('erledigte header malformed');
  const insertAt = headerEndRel + 2;
  const newErledigte = erledigte.slice(0, insertAt) + entry + erledigte.slice(insertAt);

  return {
    next: preamble + offene + newErledigte,
    removed: { title, completedAt: now.toISOString() },
  };
}

// ── file-level api ───────────────────────────────────────────────────

export async function completeTask(title, { user = 'max' } = {}) {
  const filePath = path.join(VAULT_PATH, AUFGABEN);
  const raw = await readFile(filePath, 'utf8');
  const { next, removed } = moveTaskToErledigt(raw, title);
  if (!removed) throw new Error(`task not found: ${title}`);
  await writeFile(filePath, next, 'utf8');
  return removed;
}
