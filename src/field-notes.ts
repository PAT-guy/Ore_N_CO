import { NX, NY } from './geology/engine';

export interface FieldNote { x: number; y: number; title: string; note: string }

export function readFieldNotes(value: unknown): FieldNote[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 40).flatMap((entry) => {
    if (!entry || !Number.isInteger(entry.x) || !Number.isInteger(entry.y)
      || entry.x < 0 || entry.x >= NX || entry.y < 0 || entry.y >= NY
      || typeof entry.title !== 'string' || typeof entry.note !== 'string') return [];
    return [{ x: entry.x, y: entry.y, title: entry.title.trim().slice(0, 60), note: entry.note.trim().slice(0, 500) }];
  });
}
