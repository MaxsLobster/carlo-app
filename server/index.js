import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHealthRoute } from './routes/health.js';
import { registerSetupRoutes } from './routes/setup.js';
import { registerHomeRoutes } from './routes/home.js';
import { registerChatRoute } from './routes/chat.js';
import { registerDumpRoute } from './routes/dump.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isProd = process.env.NODE_ENV === 'production';

const app = Fastify({
  logger: {
    transport: isProd ? undefined : { target: 'pino-pretty', options: { colorize: true } },
  },
});

registerHealthRoute(app);
registerSetupRoutes(app);
registerHomeRoutes(app);
registerChatRoute(app);
registerDumpRoute(app);

if (isProd) {
  await app.register(fastifyStatic, {
    root: path.join(rootDir, 'dist'),
    prefix: '/',
  });
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api')) {
      reply.code(404).send({ error: 'not found' });
      return;
    }
    reply.sendFile('index.html');
  });
}

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '0.0.0.0';

try {
  await app.listen({ port, host });
  app.log.info(`carlo-app running on http://localhost:${port}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
