import { sleep } from 'k6';

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function think([min, max]: [number, number]): void {
  sleep(min + Math.random() * (max - min));
}
