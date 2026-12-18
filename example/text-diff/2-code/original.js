import { readFile } from "node:fs/promises";

const MAX_RETRIES = 3;

export async function loadConfig(path) {
  const text = await readFile(path, "utf8");
  const config = JSON.parse(text);
  if (!config.port) {
    config.port = 8080;
  }
  return config;
}

export function retry(fn) {
  let attempts = 0;
  while (attempts < MAX_RETRIES) {
    try {
      return fn();
    } catch (error) {
      attempts++;
      console.log("Retrying", attempts);
    }
  }
  throw new Error("Too many retries");
}

function unused() {
  return null;
}
