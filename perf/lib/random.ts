import { sleep } from 'k6';

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/** Sleeps a random think time and returns it in ms, so journeys can exclude it from their duration. */
export function think([min, max]: [number, number]): number {
  const seconds = min + Math.random() * (max - min);
  sleep(seconds);
  return seconds * 1000;
}
