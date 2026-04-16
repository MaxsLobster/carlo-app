import {
  readTasks,
  tasksForUser,
  rankTasks,
  readFristen,
  fristenForUser,
  fristenForToday,
  fristenThisWeek,
} from '../lib/familyOS.js';
import { buildBriefing } from '../lib/briefing.js';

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
  // GET /api/home?user=max → { greeting, briefingFull, tasks: [max 3] }
  app.get('/api/home', async (req) => {
    const user = typeof req.query.user === 'string' ? req.query.user : 'max';
    const [briefing, tasks, fristen] = await Promise.all([
      buildBriefing(user),
      readTasks(),
      readFristen(),
    ]);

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

    return {
      user,
      briefingFull: briefing.text,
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

