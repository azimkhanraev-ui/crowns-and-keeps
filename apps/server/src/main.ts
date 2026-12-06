import { createServer } from './server';

const port = Number(process.env.PORT ?? 8787);
const { httpServer } = createServer();
httpServer.listen(port, () => {
  console.log(`[ck-server] слушаю :${port}`);
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    httpServer.close(() => process.exit(0));
  });
}
