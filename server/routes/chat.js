import Anthropic from '@anthropic-ai/sdk';
import { getApiKey } from '../lib/keychain.js';
import { buildCarloSystemPrompt } from '../lib/carloPersona.js';

const MODEL = 'claude-sonnet-4-6';
const MAX_TOKENS = 1024;

export function registerChatRoute(app) {
  // POST /api/chat
  // body: { user: "max"|"anna", messages: [{role, content}, ...] }
  // streams SSE: event: "token" data: {text}, event: "done" data: {}, event: "error" data: {error}
  app.post('/api/chat', async (req, reply) => {
    const { user = 'max', messages = [] } = req.body ?? {};

    if (!Array.isArray(messages) || messages.length === 0) {
      reply.code(400);
      return { error: 'messages required' };
    }

    const apiKey = await getApiKey();
    if (!apiKey) {
      reply.code(401);
      return { error: 'api key not configured. open the app and set it.' };
    }

    const systemPrompt = await buildCarloSystemPrompt(user);

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const send = (event, data) => {
      reply.raw.write(`event: ${event}\n`);
      reply.raw.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    const client = new Anthropic({ apiKey });

    try {
      const stream = client.messages.stream({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: systemPrompt,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
      });

      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
          send('token', { text: event.delta.text });
        }
      }

      send('done', {});
    } catch (err) {
      req.log.error(err);
      send('error', { error: err?.message ?? 'chat failed' });
    } finally {
      reply.raw.end();
    }
  });
}
