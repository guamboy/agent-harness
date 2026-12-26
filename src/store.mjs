import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

export class ValidationError extends Error {}

const LIMITS = { name: 80, email: 254, message: 1000 };

function clean(input, field) {
  const value = input?.[field];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ValidationError(`${field} is required`);
  }
  const trimmed = value.trim();
  if (trimmed.length > LIMITS[field]) {
    throw new ValidationError(`${field} must be at most ${LIMITS[field]} characters`);
  }
  return trimmed;
}

// The only shape that may leave the store. Email is deliberately absent.
export function toPublic({ id, name, message, createdAt }) {
  return { id, name, message, createdAt };
}

export class Store {
  #file;
  #queue = Promise.resolve();

  constructor(file) {
    this.#file = file;
  }

  async #read() {
    try {
      return JSON.parse(await readFile(this.#file, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }

  async list() {
    return (await this.#read()).map(toPublic).reverse();
  }

  async add(input) {
    const entry = {
      id: randomUUID(),
      name: clean(input, 'name'),
      email: clean(input, 'email'),
      message: clean(input, 'message'),
      createdAt: new Date().toISOString(),
    };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entry.email)) {
      throw new ValidationError('email is not valid');
    }
    // Writes are queued so that concurrent requests cannot lose entries.
    const write = this.#queue.then(async () => {
      const entries = [...(await this.#read()), entry];
      await mkdir(dirname(this.#file), { recursive: true });
      await writeFile(`${this.#file}.tmp`, JSON.stringify(entries, null, 2), { mode: 0o600 });
      await rename(`${this.#file}.tmp`, this.#file);
    });
    this.#queue = write.catch(() => {});
    await write;
    return toPublic(entry);
  }
}
