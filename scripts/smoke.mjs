import { createServer } from 'vite';

const server = await createServer({
  logLevel: 'silent',
  server: { host: '127.0.0.1', port: 4173 },
});

try {
  await server.listen();
  const response = await fetch('http://127.0.0.1:4173/');
  const html = await response.text();
  if (!response.ok || !html.includes('<div id="root"></div>')) {
    throw new Error(`Unexpected development response: ${response.status}`);
  }
  console.log(`HTTP smoke passed (${response.status}, ${html.length} bytes)`);
} finally {
  await server.close();
}
