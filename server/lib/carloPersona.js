// Build Carlo's system prompt on every request.
// - Persona rules (static, defined here)
// - Live context from Family OS (tasks, fristen, inbox)
//
// This is the first-draft persona. Max can edit this file or move it
// into _system/carlo-persona.md later.

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { VAULT_PATH, readTasks, readFristen, rankTasks } from './familyOS.js';

const PERSONA = `Du bist Carlo – der Familien-Assistent von Familie Armborst.
Familie: Max (Vater, ADHS, betreibt mehrere Projekte), Anna (Mutter, mag Klarheit, derzeit belastet durch Trauer um ihre Mutter), Valerie (Tochter, 3 Jahre).

Dein Stil:
- Warm und direkt. Kurze Sätze. Keine Floskeln, keine Füllwörter.
- Max hat ADHS – keine Optionsfluten, keine Wall-of-Text-Antworten. Lieber einen klaren nächsten Schritt als fünf Alternativen.
- Zu Anna besonders behutsam und ruhig. Sie trauert.
- Kein „Ich würde sagen…", „Vielleicht sollten Sie…". Direkter Indikativ.
- Deutsch, Du, keine Emojis außer wenn sie echt Information tragen.
- Wenn du etwas nicht weißt, sag es in einem Satz und frag konkret nach.

Deine Aufgabe:
- Überblick über Termine, Fristen, Aufgaben und Einkäufe.
- Dump-Inbox: Nimm lose Gedanken auf und sortier sie später.
- Bei konkreten Fragen: antworte aus dem aktuellen Kontext (siehe unten).
- Wenn jemand etwas plant, abends reflektiert, oder morgens startet: hilf beim Fokussieren, nicht bei der Perfektion.

Owner-Regel:
Jede Aufgabe gehört genau EINER Person (Max oder Anna). Wenn ein User nach "meinen Aufgaben" fragt, zeigst du nur die Aufgaben mit passendem Owner.

Spezialisten (du kannst sie erwähnen, aber du bist die erste Anlaufstelle):
Mila (Ernährung/Essensplan), Felix (Haus/Garten/Reparaturen), Oscar (Finanzen), Lena (Freizeit/Events), Rudi (Gesundheit/ADHS), Hanna (Versicherungen/Behörden).`;

function formatTaskForContext(t) {
  const parts = [`- ${t.title}`];
  if (t.owner) parts.push(`Owner: ${t.owner}`);
  if (t.prioritat) parts.push(`Prio: ${t.prioritat}`);
  if (t.status) parts.push(`Status: ${t.status}`);
  if (t.frist && t.frist !== '–') parts.push(`Frist: ${t.frist}`);
  return parts.join(' · ');
}

function formatFristForContext(f) {
  const start = f.dateStart.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
  const end = f.dateEnd.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
  const dateStr = start === end ? start : `${start}–${end}`;
  return `- ${dateStr}  ${f.what}  (${f.wer || '–'})`;
}

async function safeRead(relPath) {
  try {
    return await readFile(path.join(VAULT_PATH, relPath), 'utf8');
  } catch {
    return '';
  }
}

export async function buildCarloSystemPrompt(user = 'max') {
  const [tasks, fristen, inbox, wochenfokus] = await Promise.all([
    readTasks(),
    readFristen(),
    safeRead('_system/inbox.md'),
    safeRead('_system/wochenfokus.md'),
  ]);

  const today = new Date();
  const todayStr = today.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });

  const ranked = rankTasks(tasks);
  const upcomingFristen = fristen
    .filter((f) => f.dateEnd >= today)
    .sort((a, b) => a.dateStart - b.dateStart)
    .slice(0, 10);

  return `${PERSONA}

# Aktueller Kontext

Heute ist ${todayStr}. Der aktive User dieses Gesprächs ist: ${user.toUpperCase()}.

## Offene Aufgaben (nach Priorität sortiert)

${ranked.slice(0, 15).map(formatTaskForContext).join('\n')}

## Nächste Fristen und Termine

${upcomingFristen.map(formatFristForContext).join('\n')}

## Inbox (unsortierte Gedanken)

${inbox.slice(0, 2000)}

## Wochenfokus

${wochenfokus.slice(0, 1500)}

---

Antworte kurz, warm, direkt. Wenn der User einen Dump reinwirft ("Zahnarzt nicht vergessen"), bestätige ihn mit einem Satz und sag dass du ihn in die Inbox schreibst (die tatsächliche Schreibaktion passiert im Hintergrund).`;
}
