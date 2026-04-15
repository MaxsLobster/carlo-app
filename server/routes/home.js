import {
  readTasks,
  tasksForUser,
  rankTasks,
  readFristen,
  fristenForUser,
  fristenForToday,
  fristenThisWeek,
} from '../lib/familyOS.js';

function serializeFrist(f) {
  return {
    dateStart: f.dateStart.toISOString(),
    dateEnd: f.dateEnd.toISOString(),
    what: f.what,
    bereich: f.bereich,
    wer: f.wer,
    status: f.status,
  };
}

function serializeTask(t) {
  return {
    title: t.title,
    owner: t.owner,
    prioritaet: t.prioritat,
    status: t.status,
    frist: t.frist,
    bereich: t.bereich,
    notizen: t.notizen,
    zeitaufwand: t.zeitaufwand,
  };
}

export function registerHomeRoutes(app) {
  // Single endpoint powering the home screen.
  // GET /api/home?user=max → { greeting, briefing, tasks: [max 3] }
  app.get('/api/home', async (req) => {
    const user = typeof req.query.user === 'string' ? req.query.user : 'max';
    const [tasks, fristen] = await Promise.all([readTasks(), readFristen()]);

    const mine = tasksForUser(tasks, user);
    const ranked = rankTasks(mine);
    const top = ranked.slice(0, 3).map((t) => ({
      title: t.title,
      owner: t.owner,
      prioritaet: t.prioritat,
      status: t.status,
      frist: t.frist,
      bereich: t.bereich,
    }));

    const myFristen = fristenForUser(fristen, user);
    const termineHeute = fristenForToday(myFristen).length;
    const fristenWoche = fristenThisWeek(myFristen).length;

    return {
      user,
      greeting: greetingFor(new Date(), user),
      briefing: {
        termineHeute,
        fristenWoche,
        line: buildBriefingLine(termineHeute, fristenWoche, ranked.length),
      },
      tasks: top,
    };
  });

  // Raw tasks list (all ranked) — for the "today" swipe screen.
  app.get('/api/tasks', async (req) => {
    const user = typeof req.query.user === 'string' ? req.query.user : 'max';
    const tasks = await readTasks();
    return rankTasks(tasksForUser(tasks, user));
  });

  // Fristen for the current week.
  app.get('/api/fristen/week', async (req) => {
    const user = typeof req.query.user === 'string' ? req.query.user : 'max';
    const fristen = await readFristen();
    const mine = fristenForUser(fristen, user);
    return fristenThisWeek(mine).map(serializeFrist);
  });

  // Everything for the "Heute" drawer, in one call.
  app.get('/api/today', async (req) => {
    const user = typeof req.query.user === 'string' ? req.query.user : 'max';
    const [tasks, fristen] = await Promise.all([readTasks(), readFristen()]);
    const myTasks = rankTasks(tasksForUser(tasks, user));
    const myFristen = fristenForUser(fristen, user);
    return {
      user,
      termineHeute: fristenForToday(myFristen).map(serializeFrist),
      fristenWoche: fristenThisWeek(myFristen).map(serializeFrist),
      aufgaben: myTasks.map(serializeTask),
    };
  });
}

function greetingFor(date, user) {
  const h = date.getHours();
  const name = user.charAt(0).toUpperCase() + user.slice(1);
  if (h < 5) return `Noch wach, ${name}?`;
  if (h < 11) return `Guten Morgen, ${name}.`;
  if (h < 14) return `Hallo ${name}.`;
  if (h < 18) return `Guten Nachmittag, ${name}.`;
  if (h < 22) return `Guten Abend, ${name}.`;
  return `Gute Nacht, ${name}.`;
}

function buildBriefingLine(termineHeute, fristenWoche, offeneTasks) {
  const parts = [];
  if (termineHeute === 0) parts.push('keine Termine heute');
  else if (termineHeute === 1) parts.push('1 Termin heute');
  else parts.push(`${termineHeute} Termine heute`);

  if (fristenWoche === 1) parts.push('1 Frist diese Woche');
  else if (fristenWoche > 1) parts.push(`${fristenWoche} Fristen diese Woche`);

  if (offeneTasks > 0) parts.push(`${offeneTasks} offene ${offeneTasks === 1 ? 'Aufgabe' : 'Aufgaben'}`);

  return parts.join(' · ');
}
