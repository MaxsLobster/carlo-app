// Ad-hoc test of moveTaskToErledigt with three fixtures:
//   - remove middle task
//   - remove first task
//   - remove last task
// No file writes, no test framework, just pure-function assertions.

import { moveTaskToErledigt } from '../server/lib/familyOSMutate.js';

const FIXTURE = `# Aufgaben Zentral

> preamble stuff

---

## Offene Aufgaben

### Task A
- **Owner:** Max
- **Priorität:** 🔴 Dringend

---

### Task B
- **Owner:** Max
- **Priorität:** 🟡 Wichtig

---

### Task C
- **Owner:** Anna
- **Priorität:** 🟢 Irgendwann

---

## Erledigte Aufgaben

### ✅ Alte Aufgabe
- **Erledigt am:** 01.04.2026
- **Ergebnis:** Fertig.
`;

const fixedNow = new Date('2026-04-15T12:00:00');

function run(label, title) {
  const { next, removed } = moveTaskToErledigt(FIXTURE, title, fixedNow);
  console.log(`--- ${label}: ${title} ---`);
  console.log(`removed: ${removed ? removed.title : 'NOT FOUND'}`);
  // Verify task is gone from offene, present in erledigte
  const offeneIdx = next.indexOf('## Offene Aufgaben');
  const erledigteIdx = next.indexOf('## Erledigte Aufgaben');
  const offeneSection = next.slice(offeneIdx, erledigteIdx);
  const erledigteSection = next.slice(erledigteIdx);
  const stillInOffene = offeneSection.includes(`### ${title}\n`);
  const nowInErledigte = erledigteSection.includes(`### ✅ ${title}\n`);
  const hasErledigtAm = erledigteSection.includes(`### ✅ ${title}\n- **Erledigt am:** 15.04.2026`);
  console.log(`  still in offene:   ${stillInOffene}`);
  console.log(`  now in erledigte:  ${nowInErledigte}`);
  console.log(`  has erledigt-am:   ${hasErledigtAm}`);
  if (stillInOffene || !nowInErledigte || !hasErledigtAm) {
    console.error('  ❌ FAIL');
    process.exit(1);
  }
  // Sanity: offene section still contains a valid separator structure
  const sepCount = (offeneSection.match(/\n---\n/g) || []).length;
  console.log(`  offene separators: ${sepCount}`);
  console.log(`  ✓ pass`);
  console.log();
}

run('middle', 'Task B');
run('first', 'Task A');
run('last', 'Task C');

// And verify "not found" returns cleanly
const { removed: missing } = moveTaskToErledigt(FIXTURE, 'Task Z', fixedNow);
console.log(`--- not-found case ---`);
console.log(`  removed: ${missing}  ${missing === null ? '✓ pass' : '❌ FAIL'}`);
if (missing !== null) process.exit(1);

console.log('\nall good.');
