import { completeTask } from '../lib/familyOSMutate.js';

export function registerTasksRoutes(app) {
  // POST /api/tasks/complete
  // body: { title: string, user?: string }
  // Accepts both application/json and (for navigator.sendBeacon) text/plain JSON.
  app.post('/api/tasks/complete', async (req, reply) => {
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); }
      catch { body = {}; }
    }
    const { title, user = 'max' } = body ?? {};
    if (typeof title !== 'string' || title.trim().length === 0) {
      reply.code(400);
      return { error: 'title required' };
    }
    try {
      const removed = await completeTask(title.trim(), { user });
      return { ok: true, ...removed };
    } catch (err) {
      req.log.error(err);
      reply.code(err.message?.startsWith('task not found') ? 404 : 500);
      return { error: err.message ?? 'could not complete task' };
    }
  });
}
