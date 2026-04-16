// Morgen-Briefing builder — Wellness-Hotel-Concierge, nicht Sekretärin.
//
// Reads all 4 Family-OS files and builds a structured briefing per user.
// No Claude API call — deterministic, instant, free.

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  VAULT_PATH,
  readTasks,
  tasksForUser,
  rankTasks,
  readFristen,
  fristenForUser,
  fristenForToday,
  fristenThisWeek,
} from './familyOS.js';

// ── public api ────────────────────────────────────────────────────────

export async function buildBriefing(user = 'max', now = new Date()) {
  const name = user === 'anna' ? 'Anna' : 'Max';
  const isAnna = user === 'anna';

  const [tasks, fristen, inboxRaw, wochenfokusRaw] = await Promise.all([
    readTasks(),
    readFristen(),
    safeRead('_system/inbox.md'),
    safeRead('_system/wochenfokus.md'),
  ]);

  const myTasks = rankTasks(tasksForUser(tasks, user))
    .filter((t) => {
      const s = (t.status || '').trim();
      return s.startsWith('⬜') || s.startsWith('➡️');
    })
    .slice(0, 3);

  const myFristen = fristenForUser(fristen, user);
  const termineHeute = fristenForToday(myFristen, now);
  const fristenWoche = fristenThisWeek(myFristen, now);

  const inboxMessages = parseInboxMessages(inboxRaw, user, now);
  const dailyReminders = parseInboxReminders(inboxRaw, user);
  const wochenfokus = parseWochenfokus(wochenfokusRaw);

  // ── assemble lines ──────────────────────────────────────────────

  const lines = [];

  // 1. greeting
  lines.push(greeting(now, name));
  lines.push('');

  // 2. Tagesklarheit — Termine heute
  if (termineHeute.length > 0) {
    for (const t of termineHeute) {
      const statusClean = (t.status || '').replace(/^[⬜➡️⏳✅❓]+\s*/, '').trim();
      const extra = statusClean ? ` — ${statusClean}` : '';
      lines.push(`📅 Heute: ${stripMarkdown(cleanEmoji(t.what))}${extra}`);
    }
  } else {
    lines.push('📅 Freier Tag heute — genieß ihn! 🌿');
  }

  // 3. Fristen nächste 7 Tage (nur wenn vorhanden, ohne Duplikate von heute)
  const todayStart = new Date(now); todayStart.setHours(0, 0, 0, 0);
  const fristenNurWoche = fristenWoche.filter((f) => {
    // skip today's termine (shown above) and past fristen
    if (termineHeute.some((t) => t.what === f.what)) return false;
    if (f.dateEnd < todayStart) return false;
    return true;
  });
  if (fristenNurWoche.length > 0) {
    const items = fristenNurWoche.map((f) => {
      const spanDays = Math.round((f.dateEnd - f.dateStart) / (1000 * 60 * 60 * 24)) + 1;
      const what = stripMarkdown(cleanEmoji(f.what));
      if (spanDays > 3) {
        // Long range: show as "11.–30.04." not "Sa., 11.04."
        const s = fmtShort(f.dateStart);
        const e = fmtShort(f.dateEnd);
        return `${s}–${e} ${what}`;
      }
      const d = f.dateStart.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
      return `${d} ${what}`;
    });
    lines.push(`⚠️ Diese Woche: ${items.join(' · ')}`);
  }

  // 4. Inbox-Nachrichten für heute
  if (inboxMessages.length > 0) {
    lines.push('');
    for (const msg of inboxMessages) {
      lines.push(`💌 ${msg}`);
    }
  }

  // 5. Tägliche Erinnerungen
  if (dailyReminders.length > 0) {
    lines.push('');
    for (const rem of dailyReminders) {
      lines.push(`👁️ ${rem}`);
    }
  }

  // 6. Top-3 Aufgaben
  if (myTasks.length > 0) {
    lines.push('');
    lines.push(isAnna ? 'Deine offenen Aufgaben:' : 'Deine Top-Aufgaben:');
    for (const t of myTasks) {
      const prio = (t.prioritat || '').slice(0, 2);
      const icon = prio === '🔴' ? '🔴' : prio === '🟡' ? '🟡' : '🟢';
      lines.push(`• ${icon} ${t.title}`);
    }
  }

  // 7. Wochenfokus
  if (wochenfokus) {
    lines.push('');
    lines.push(`Diese Woche im Fokus: ${wochenfokus}`);
  }

  return {
    user,
    text: lines.join('\n'),
    sections: {
      termineHeute: termineHeute.length,
      fristenWoche: fristenNurWoche.length,
      inboxMessages: inboxMessages.length,
      dailyReminders: dailyReminders.length,
      tasks: myTasks.length,
      hasWochenfokus: !!wochenfokus,
    },
  };
}

// ── greeting ──────────────────────────────────────────────────────────

function greeting(now, name) {
  const h = now.getHours();
  if (h < 5) return `Noch wach, ${name}? 🌙`;
  if (h < 11) return `Guten Morgen ${name} ☀️`;
  if (h < 14) return `Hallo ${name} 👋`;
  if (h < 18) return `Guten Nachmittag ${name} 🌤️`;
  if (h < 22) return `Guten Abend ${name} 🌇`;
  return `Gute Nacht, ${name} 🌙`;
}

// ── inbox parser ──────────────────────────────────────────────────────

function parseInboxMessages(raw, user, now) {
  if (!raw) return [];
  const name = user === 'anna' ? 'Anna' : 'Max';
  const todayStr = formatDateDE(now);
  const blocks = splitInboxBlocks(raw);
  const messages = [];

  for (const block of blocks) {
    const header = block.header.toLowerCase();

    // Skip blocks not addressed to this user
    if (!header.includes(`für ${name.toLowerCase()}`)) continue;

    // Skip "Tägliche Erinnerung" blocks (handled separately)
    if (header.includes('tägliche erinnerung')) continue;

    // Skip "Für Anna/Max zu klären" and "Für Beide" list sections
    if (header.includes('zu klären') || header.includes('zu besprechen')) continue;

    // Date logic
    const dateInHeader = extractDateFromHeader(block.header);

    if (header.includes('erst am') && dateInHeader) {
      // "erst am Montag (20.04.)" → ONLY show on that date
      if (dateInHeader !== todayStr) continue;
    } else if (dateInHeader) {
      // "heute (16.04.)" → show on that date
      if (dateInHeader !== todayStr) continue;
    }
    // "beim nächsten Briefing zeigen" → always show (no date constraint)
    // blocks with no date and no "erst am" → always show

    // Skip if already marked as shown
    if (block.body.includes('✅ Gezeigt im Briefing')) continue;

    // Build the message — take first meaningful line(s) of body, max 3 lines
    const bodyLines = block.body
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.startsWith('>') && !l.startsWith('✅'));

    if (bodyLines.length === 0) continue;
    let msg = bodyLines.slice(0, 2).join(' ');
    if (msg.length > 150) msg = msg.slice(0, 147) + '…';
    messages.push(msg);
  }

  return messages;
}

function parseInboxReminders(raw, user) {
  if (!raw) return [];
  const name = user === 'anna' ? 'Anna' : 'Max';
  const blocks = splitInboxBlocks(raw);
  const reminders = [];

  for (const block of blocks) {
    const header = block.header.toLowerCase();
    if (!header.includes('tägliche erinnerung')) continue;
    if (!header.includes(`für ${name.toLowerCase()}`)) continue;

    // Extract the key reminder from body
    const bodyLines = block.body
      .split('\n')
      .map((l) => l.replace(/^-\s*/, '').trim())
      .filter((l) => l.length > 0 && !l.startsWith('_') && !l.startsWith('>'));

    // Take the first concrete reminder line, keep it short
    if (bodyLines.length > 0) {
      let rem = bodyLines[0];
      if (rem.length > 80) rem = rem.slice(0, 77) + '…';
      reminders.push(rem);
    }
  }

  return reminders;
}

function splitInboxBlocks(raw) {
  // Split on ### headers. Each block = { header, body }.
  const parts = raw.split(/^###\s+/m).slice(1);
  return parts.map((part) => {
    const newline = part.indexOf('\n');
    if (newline < 0) return { header: part.trim(), body: '' };
    return {
      header: part.slice(0, newline).trim(),
      body: part.slice(newline + 1).trim(),
    };
  });
}

function extractDateFromHeader(header) {
  // Match (DD.MM.) or (DD.MM.YYYY) in the header
  const m = header.match(/\((\d{1,2})\.(\d{1,2})\.(?:\d{4})?\)/);
  if (!m) return null;
  return `${m[1].padStart(2, '0')}.${m[2].padStart(2, '0')}`;
}

function formatDateDE(date) {
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}`;
}

// ── wochenfokus parser ────────────────────────────────────────────────

function parseWochenfokus(raw) {
  if (!raw) return null;
  // Find the latest ## KW section, grab "Diese Woche wichtig:" items
  const sections = raw.split(/^## /m).slice(1);
  if (sections.length === 0) return null;
  const latest = sections[0]; // most recent KW at the top

  const wichtigMatch = latest.match(/Diese Woche wichtig:\s*\n([\s\S]*?)(?:\n###|\n---|\n$)/);
  if (!wichtigMatch) return null;

  const items = wichtigMatch[1]
    .split('\n')
    .map((l) => l.replace(/^\d+\.\s*/, '').trim())
    .filter((l) => l.length > 0)
    .map(cleanEmoji);

  // Return the top item (most important) or joined short
  return items.length > 0 ? items[0] : null;
}

// ── helpers ───────────────────────────────────────────────────────────

function cleanEmoji(str) {
  return str.replace(/^[🔴🟡🟢📅🏥💻💭⚫🎂💒☀️🕊️]+\s*/, '').trim();
}

function stripMarkdown(str) {
  return str.replace(/~~(.*?)~~/g, '$1').replace(/\*\*(.*?)\*\*/g, '$1').replace(/__(.*?)__/g, '$1');
}

function fmtShort(d) {
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`;
}

async function safeRead(relPath) {
  try {
    return await readFile(path.join(VAULT_PATH, relPath), 'utf8');
  } catch {
    return '';
  }
}
