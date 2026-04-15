import Anthropic from '@anthropic-ai/sdk';
import { getApiKey } from '../lib/keychain.js';
import { buildCarloSystemPrompt } from '../lib/carloPersona.js';
import { appendToInbox } from '../lib/inbox.js';

const MODEL = 'claude-sonnet-4-6';
const MAX_TOKENS = 1024;
const MAX_STEPS = 4;

const TOOLS = [
  {
    name: 'dump_to_inbox',
    description:
      'Schreibe einen kurzen Gedanken, eine Idee oder eine Erinnerung in die Familien-Dump-Inbox. ' +
      'Nutze das, wenn der User dir einen losen Gedanken zuwirft ("Valerie braucht neue Sandalen", ' +
      '"Nicht vergessen: Zahnarzt", "pack das in die Inbox") oder explizit um Speicherung bittet. ' +
      'Nutze es NICHT für strukturierte Aufgaben mit Priorität/Frist (die kommen später in aufgaben-zentral) ' +
      'und NICHT wenn der User nur plaudert oder Carlo etwas fragt.',
    input_schema: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description: 'Der Gedanke, wortgetreu oder leicht bereinigt. Keine Ergänzungen, kein Kommentar.',
        },
      },
      required: ['text'],
    },
  },
];

export function registerChatRoute(app) {
  // POST /api/chat
  // body: { user, messages: [{role, content}, ...] }
  // streams SSE: token, tool, done, error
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
      let history = messages.map((m) => ({ role: m.role, content: m.content }));

      for (let step = 0; step < MAX_STEPS; step++) {
        const { assistantContent, stopReason } = await streamOnce({
          client, systemPrompt, history, send, logger: req.log,
        });

        history.push({ role: 'assistant', content: assistantContent });

        if (stopReason !== 'tool_use') break;

        // Execute tool calls and append a tool_result user message.
        const toolUseBlocks = assistantContent.filter((b) => b.type === 'tool_use');
        const toolResults = [];
        for (const block of toolUseBlocks) {
          const result = await executeTool(block.name, block.input, user, send, req.log);
          toolResults.push({
            type: 'tool_result',
            tool_use_id: block.id,
            content: typeof result === 'string' ? result : JSON.stringify(result),
          });
        }
        history.push({ role: 'user', content: toolResults });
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

// Run one streaming pass and collect assistant content blocks + final stop reason.
async function streamOnce({ client, systemPrompt, history, send, logger }) {
  const stream = client.messages.stream({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    system: systemPrompt,
    messages: history,
    tools: TOOLS,
  });

  const assistantContent = [];
  const openBlocks = {}; // index → { type, text | toolUse }
  let stopReason = null;

  for await (const event of stream) {
    switch (event.type) {
      case 'content_block_start': {
        const cb = event.content_block;
        if (cb.type === 'text') {
          openBlocks[event.index] = { kind: 'text', text: '' };
        } else if (cb.type === 'tool_use') {
          openBlocks[event.index] = {
            kind: 'tool_use',
            id: cb.id,
            name: cb.name,
            jsonBuffer: '',
          };
        }
        break;
      }
      case 'content_block_delta': {
        const entry = openBlocks[event.index];
        if (!entry) break;
        if (event.delta.type === 'text_delta') {
          entry.text += event.delta.text;
          send('token', { text: event.delta.text });
        } else if (event.delta.type === 'input_json_delta') {
          entry.jsonBuffer += event.delta.partial_json;
        }
        break;
      }
      case 'content_block_stop': {
        const entry = openBlocks[event.index];
        if (!entry) break;
        if (entry.kind === 'text') {
          assistantContent.push({ type: 'text', text: entry.text });
        } else if (entry.kind === 'tool_use') {
          let input = {};
          try { input = JSON.parse(entry.jsonBuffer || '{}'); }
          catch (e) { logger?.warn({ err: e }, 'tool_use json parse failed'); }
          assistantContent.push({
            type: 'tool_use',
            id: entry.id,
            name: entry.name,
            input,
          });
        }
        delete openBlocks[event.index];
        break;
      }
      case 'message_delta': {
        if (event.delta?.stop_reason) stopReason = event.delta.stop_reason;
        break;
      }
    }
  }

  return { assistantContent, stopReason };
}

async function executeTool(name, input, user, send, logger) {
  if (name === 'dump_to_inbox') {
    send('tool', { tool: name, status: 'running', text: input.text });
    try {
      const res = await appendToInbox(input.text, { user });
      send('tool', { tool: name, status: 'ok' });
      return { ok: true, savedAt: res.savedAt };
    } catch (err) {
      logger?.error(err);
      send('tool', { tool: name, status: 'error', error: err.message });
      return { ok: false, error: err.message };
    }
  }
  return { ok: false, error: `unknown tool: ${name}` };
}
