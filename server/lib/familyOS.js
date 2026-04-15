// family os reader — parses the obsidian markdown vault.
// read-only for now. writes come with milestone 6 (/dump).

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const DEFAULT_VAULT = path.join(
  os.homedir(),
  'Library',
  'Mobile Documents',
  'com~apple~CloudDocs',
  'Family OS',
);

export const VAULT_PATH = process.env.CARLO_VAULT_PATH || DEFAULT_VAULT;

function vaultFile(relative) {
  return path.join(VAULT_PATH, relative);
}

// ── aufgaben-zentral.md ───────────────────────────────────────────────

// A task is a `### <title>` block with bullet fields until the next `---` or `###`.
// Returns { title, owner, prioritaet, status, frist, bereich, zeitaufwand, ort, energie, notizen }.
export async function readTasks() {
  let raw;
  try {
    raw = await readFile(vaultFile('_system/aufgaben-zentral.md'), 'utf8');
  } catch {
    return [];
  }

  // Only parse the "Offene Aufgaben" section — everything before "Erledigte Aufgaben".
  const offeneStart = raw.indexOf('## Offene Aufgaben');
  const erledigtStart = raw.indexOf('## Erledigte Aufgaben');
  const section = raw.slice(
    offeneStart >= 0 ? offeneStart : 0,
    erledigtStart >= 0 ? erledigtStart : raw.length,
  );

  const blocks = section.split(/^###\s+/m).slice(1); // drop preamble

  return blocks.map((block) => {
    const lines = block.split('\n');
    const title = lines[0].trim();
    const task = { title };
    for (const line of lines.slice(1)) {
      const m = line.match(/^\s*-\s+\*\*(.+?):\*\*\s*(.+)$/);
      if (!m) continue;
      const key = m[1].toLowerCase().replace(/ä/g, 'a');
      task[key] = m[2].trim();
    }
    return task;
  }).filter((t) => t.title && !t.title.startsWith('✅'));
}

// Filter tasks for a given user. User sees tasks where they are owner
// (including shared ownership like "Max (treibt), Anna …").
export function tasksForUser(tasks, user) {
  const name = user.toLowerCase();
  return tasks.filter((t) => {
    const owner = (t.owner || '').toLowerCase();
    if (!owner) return false;
    return owner.includes(name);
  });
}

// Priority + status ranking: dringend first, then next-step, then wichtig, then irgendwann.
const PRIO_WEIGHT = {
  '🔴': 0,
  '🟡': 1,
  '🟢': 2,
};
const STATUS_WEIGHT = {
  '➡️': 0,
  '⬜': 1,
  '⏳': 2,
};

export function rankTasks(tasks) {
  return [...tasks].sort((a, b) => {
    const ap = PRIO_WEIGHT[(a.prioritat || '').slice(0, 2)] ?? 9;
    const bp = PRIO_WEIGHT[(b.prioritat || '').slice(0, 2)] ?? 9;
    if (ap !== bp) return ap - bp;
    const as = STATUS_WEIGHT[(a.status || '').slice(0, 2)] ?? 9;
    const bs = STATUS_WEIGHT[(b.status || '').slice(0, 2)] ?? 9;
    return as - bs;
  });
}

// ── fristen-kalender.md ───────────────────────────────────────────────

// Parse the month tables. Returns [{ dateStart, dateEnd, what, bereich, wer, status }].
// Dates in the file are "14.04.", "11.–30.04.", etc. Year is inferred from the heading
// ("## April 2026"). Range dates use dateStart = first day, dateEnd = last day.
export async function readFristen() {
  let raw;
  try {
    raw = await readFile(vaultFile('_system/fristen-kalender.md'), 'utf8');
  } catch {
    return [];
  }

  const MONTH_NAMES = {
    januar: 0, februar: 1, märz: 2, maerz: 2, april: 3, mai: 4, juni: 5,
    juli: 6, august: 7, september: 8, oktober: 9, november: 10, dezember: 11,
  };

  const out = [];
  const sections = raw.split(/^## /m).slice(1);
  for (const section of sections) {
    const headline = section.split('\n', 1)[0].trim();
    const headlineLower = headline.toLowerCase();
    // month section headings look like "April 2026". skip non-month sections.
    const headMatch = headlineLower.match(/^([a-zäö]+)\s+(\d{4})/);
    if (!headMatch) continue;
    const monthIdx = MONTH_NAMES[headMatch[1]];
    const year = Number(headMatch[2]);
    if (monthIdx == null) continue;

    for (const line of section.split('\n')) {
      const cells = line.split('|').map((c) => c.trim());
      // first and last are empty because table rows start/end with |
      if (cells.length < 6) continue;
      if (cells[1] === 'Datum' || /^-+$/.test(cells[1])) continue;
      if (!cells[1]) continue;

      const datum = cells[1];
      const parsed = parseDateCell(datum, monthIdx, year);
      if (!parsed) continue;

      out.push({
        dateStart: parsed.start,
        dateEnd: parsed.end,
        what: cells[2],
        bereich: cells[3],
        wer: cells[4],
        status: cells[5],
      });
    }
  }
  return out;
}

function parseDateCell(datum, sectionMonth, sectionYear) {
  // "14.04." — single day
  // "11.–30.04." — range within same month
  // "Frei!" — skip
  const singleMatch = datum.match(/^(\d{1,2})\.(\d{1,2})\.?$/);
  if (singleMatch) {
    const day = Number(singleMatch[1]);
    const month = Number(singleMatch[2]) - 1;
    const d = new Date(sectionYear, month, day);
    return { start: d, end: d };
  }
  const rangeMatch = datum.match(/^(\d{1,2})\.[–-](\d{1,2})\.(\d{1,2})\.?$/);
  if (rangeMatch) {
    const startDay = Number(rangeMatch[1]);
    const endDay = Number(rangeMatch[2]);
    const month = Number(rangeMatch[3]) - 1;
    return {
      start: new Date(sectionYear, month, startDay),
      end: new Date(sectionYear, month, endDay),
    };
  }
  return null;
}

// ── briefing logic ────────────────────────────────────────────────────

export function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

// "Termin heute" = concrete appointment, not a long planning window.
// Ranges longer than 3 days count as a period, not a Termin.
const MAX_TERMIN_SPAN_DAYS = 3;

export function fristenForToday(fristen, today = new Date()) {
  return fristen.filter((f) => {
    const spanDays = Math.round((f.dateEnd - f.dateStart) / (1000 * 60 * 60 * 24)) + 1;
    if (spanDays > MAX_TERMIN_SPAN_DAYS) return false;
    return today >= startOfDay(f.dateStart) && today <= endOfDay(f.dateEnd);
  });
}

export function fristenThisWeek(fristen, today = new Date()) {
  const { monday, sunday } = weekBounds(today);
  return fristen.filter((f) => {
    // any overlap with [monday, sunday]
    return f.dateEnd >= monday && f.dateStart <= sunday;
  });
}

export function fristenForUser(fristen, user) {
  const name = user.toLowerCase();
  return fristen.filter((f) => {
    const wer = (f.wer || '').toLowerCase();
    return wer.includes(name) || wer.includes('beide') || wer.includes('familie');
  });
}

function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function endOfDay(d) { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; }

function weekBounds(today = new Date()) {
  const t = startOfDay(today);
  const dow = (t.getDay() + 6) % 7; // monday = 0
  const monday = new Date(t); monday.setDate(t.getDate() - dow);
  const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6); sunday.setHours(23, 59, 59, 999);
  return { monday, sunday };
}
