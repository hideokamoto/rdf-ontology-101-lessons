import fs from 'node:fs';
import { TEXT_FILES, buildWorld } from '../src/model.ts';
import type { Source } from '../src/model.ts';

const read = (path: string) => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
export const source: Source = {
  apps: JSON.parse(read('data/apps.json')).apps,
  texts: Object.fromEntries(TEXT_FILES.map((f) => [f.id, read(f.path)])),
};
export const world = (options?: Parameters<typeof buildWorld>[1]) => buildWorld(source, options);
