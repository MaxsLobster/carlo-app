export function registerHealthRoute(app) {
  app.get('/api/health', async () => ({
    ok: true,
    name: 'carlo-app',
    time: new Date().toISOString(),
  }));
}
