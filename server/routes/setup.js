import { getApiKey, setApiKey, deleteApiKey } from '../lib/keychain.js';

export function registerSetupRoutes(app) {
  // Is the API key configured? Never returns the key itself.
  app.get('/api/setup/status', async () => {
    const key = await getApiKey();
    return {
      configured: Boolean(key),
      // show last 4 only, for user confirmation
      hint: key ? `sk-…${key.slice(-4)}` : null,
    };
  });

  // Store a new API key in macOS Keychain.
  app.post('/api/setup/key', async (req, reply) => {
    const { key } = req.body ?? {};
    if (typeof key !== 'string' || !key.startsWith('sk-') || key.length < 20) {
      reply.code(400);
      return { error: 'expected a valid anthropic api key starting with sk-' };
    }
    try {
      await setApiKey(key);
      return { ok: true };
    } catch (err) {
      req.log.error(err);
      reply.code(500);
      return { error: 'could not store key in keychain' };
    }
  });

  // Remove the key (e.g. if user switches accounts).
  app.delete('/api/setup/key', async () => {
    await deleteApiKey();
    return { ok: true };
  });
}
