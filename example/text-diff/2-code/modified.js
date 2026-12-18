import { readFile } from "node:fs/promises";

const MAX_RETRIES = 5;
const DEFAULT_PORT = 8080;

export async function loadConfig(path) {
  const text = await readFile(path, "utf8");
  const config = JSON.parse(text);
  config.port ??= DEFAULT_PORT;
  return config;
}

export async function retry(fn) {
  let attempts = 0;
  while (attempts < MAX_RETRIES) {
    try {
      return await fn();
    } catch (error) {
      attempts++;
      console.warn(`Retrying (${attempts}/${MAX_RETRIES})`, error);
    }
  }
  throw new Error("Too many retries");
}
