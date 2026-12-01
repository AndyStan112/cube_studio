import { createHash, webcrypto } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import bundledText from './algorithmCatalog.json?raw';
import type { AlgorithmCatalog } from './api';

const values = new Map<string, string>();
const request = vi.fn();
const bundled = JSON.parse(bundledText) as AlgorithmCatalog & { revision: number };

function response(text: string, hash = createHash('sha256').update(text).digest('hex')) {
  return new Response(text, { headers: { 'X-Catalog-Hash': hash } });
}

beforeEach(() => {
  vi.resetModules();
  values.clear();
  request.mockReset();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('fetch', request);
});

afterEach(() => vi.unstubAllGlobals());

it('offers a verified newer snapshot and shares it with lessons and drills after acceptance', async () => {
  const snapshot = structuredClone(bundled);
  snapshot.revision++;
  snapshot.algorithms.find(algorithm => algorithm.id === 'sune')!.name = 'Sune revised · OLL 27';
  request.mockResolvedValueOnce(response(JSON.stringify(snapshot)));

  const current = await import('./catalogSnapshot');
  const update = await current.checkCatalogUpdate(new AbortController().signal);
  expect(update?.revision).toBe(snapshot.revision);
  expect(current.activeCatalog.revision).toBe(bundled.revision);
  expect(values.size).toBe(0);
  current.saveCatalogUpdate(update!);
  vi.resetModules();
  const next = await import('./catalogSnapshot');
  expect(next.activeCatalog.revision).toBe(snapshot.revision);
  expect(next.activeCatalog.algorithms.find(algorithm => algorithm.id === 'sune')?.name).toBe('Sune revised · OLL 27');
  const { skills } = await import('./curriculum');
  const { drillCases, drillsFor } = await import('./drills');
  expect(skills['cmll-orient'].slides[0].title).toBe('Sune revised');
  expect(drillCases(drillsFor('roux').find(drill => drill.id === 'cmll-orient')!)).toHaveLength(skills['cmll-orient'].cases.length);

  request.mockResolvedValueOnce(response(bundledText));
  expect(await next.checkCatalogUpdate(new AbortController().signal)).toBeNull();
});

it('ignores legacy and identical responses and rejects hash or revision conflicts', async () => {
  const { checkCatalogUpdate } = await import('./catalogSnapshot');
  const signal = new AbortController().signal;
  request.mockResolvedValueOnce(new Response(null, { status: 404 }));
  expect(await checkCatalogUpdate(signal)).toBeNull();
  request.mockResolvedValueOnce(response(bundledText));
  expect(await checkCatalogUpdate(signal)).toBeNull();
  request.mockResolvedValueOnce(response(bundledText, 'incorrect'));
  await expect(checkCatalogUpdate(signal)).rejects.toThrow('hash');
  request.mockResolvedValueOnce(response(JSON.stringify(bundled)));
  await expect(checkCatalogUpdate(signal)).rejects.toThrow('different content');
  expect(values.size).toBe(0);
});
