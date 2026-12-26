import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Store, ValidationError } from './store.mjs';

const MAX_BODY_BYTES = 10_000;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  if (size > MAX_BODY_BYTES) throw new HttpError(413, 'body too large');
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'body must be JSON');
  }
}

function send(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

export function createApp(store) {
  return createServer(async (request, response) => {
    try {
      const path = request.url.split('?')[0];
      if (path !== '/entries') throw new HttpError(404, 'not found');
      if (request.method === 'GET') return send(response, 200, await store.list());
      if (request.method === 'POST') {
        return send(response, 201, await store.add(await readJson(request)));
      }
      throw new HttpError(405, 'method not allowed');
    } catch (error) {
      if (error instanceof ValidationError) return send(response, 400, { error: error.message });
      if (error instanceof HttpError) return send(response, error.status, { error: error.message });
      // Log the error type only: messages can contain submitted data.
      console.error('request failed:', error.name);
      send(response, 500, { error: 'internal error' });
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 3000);
  createApp(new Store(process.env.DATA_FILE ?? 'data/entries.json')).listen(port, '127.0.0.1', () => {
    console.log(`Guestbook on http://127.0.0.1:${port}/entries`);
  });
}
