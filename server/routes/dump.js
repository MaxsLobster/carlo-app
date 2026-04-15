import { appendToInbox } from '../lib/inbox.js';

export function registerDumpRoute(app) {
  app.post('/api/dump', async (req, reply) => {
    const { text, user = 'max' } = req.body ?? {};
    if (typeof text !== 'string' || text.trim().length === 0) {
      reply.code(400);
      return { error: 'text required' };
    }
    try {
      const result = await appendToInbox(text, { user });
      return { ok: true, ...result };
    } catch (err) {
      req.log.error(err);
      reply.code(500);
      return { error: 'could not write to inbox' };
    }
  });
}
