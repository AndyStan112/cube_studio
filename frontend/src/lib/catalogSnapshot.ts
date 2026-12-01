import bundledText from './algorithmCatalog.json?raw';
import type { AlgorithmCatalog } from './api';
import { moveInfo } from './cube';
import { readStored } from './offline';

type CatalogSnapshot = AlgorithmCatalog & { revision: number };
export type CatalogUpdate = { revision: number; hash: string; text: string };
const storageKey = 'cube-studio-accepted-catalog-v1';
const bundled = JSON.parse(bundledText) as CatalogSnapshot;
const requiredSets = ['f2l', 'oll', 'pll', 'cmll', 'oh-oll', 'oh-pll'];

function parseCatalog(text: string): CatalogSnapshot {
  const snapshot = JSON.parse(text) as CatalogSnapshot;
  if (!Number.isSafeInteger(snapshot.revision) || snapshot.revision < 1 ||
      !Array.isArray(snapshot.sets) || !Array.isArray(snapshot.algorithms)) {
    throw Error('Invalid catalog snapshot.');
  }
  if (snapshot.sets.some(set => !set.id || typeof set.name !== 'string' || typeof set.description !== 'string' ||
      !Array.isArray(set.sections) || set.sections.some(section => !section.id || typeof section.name !== 'string'))) {
    throw Error('Invalid catalog set.');
  }
  const sets = new Map(snapshot.sets.map(set => [set.id, new Set(set.sections.map(section => section.id))]));
  if (sets.size !== snapshot.sets.length || new Set(snapshot.algorithms.map(algorithm => algorithm.id)).size !== snapshot.algorithms.length) {
    throw Error('Duplicate catalog entries.');
  }
  for (const algorithm of snapshot.algorithms) {
    if (!algorithm.id || typeof algorithm.name !== 'string' || typeof algorithm.description !== 'string' ||
        !Array.isArray(algorithm.memberships) || !algorithm.memberships.length) throw Error('Invalid algorithm.');
    if (!Array.isArray(algorithm.variations) || !algorithm.variations.length) throw Error('Missing algorithm variation.');
    for (const variation of algorithm.variations) {
      if (!variation.id || typeof variation.name !== 'string' || typeof variation.moves !== 'string' || !variation.moves.trim()) throw Error('Missing algorithm moves.');
      for (const move of variation.moves.trim().split(/\s+/)) moveInfo(move, algorithm.puzzle_size ?? 3);
    }
    for (const member of algorithm.memberships) {
      const sections = sets.get(member.set_id);
      if (!sections || !Array.isArray(member.section_ids) || (member.set_id === 'cmll' && !member.section_ids.length) || member.section_ids.some(section => !sections.has(section))) throw Error('Invalid catalog membership.');
    }
  }

  // The current curriculum builds lessons over these sets and treats each section as a lesson.
  for (const id of requiredSets) {
    const sections = sets.get(id);
    if (!sections?.size || [...sections].some(section => !hasCase(id, section))) throw Error('Catalog requires a newer app.');
  }
  if (!['corner-orientation', 'corner-permutation'].every(section => hasCase('2-look-cmll', section))) {
    throw Error('Catalog requires a newer app.');
  }
  return snapshot;

  function hasCase(id: string, section: string) {
    return snapshot.algorithms.some(algorithm => algorithm.memberships.some(
      member => member.set_id === id && member.section_ids.includes(section),
    ));
  }
}

function loadCatalog() {
  const accepted = readStored<CatalogUpdate | null>(storageKey, null);
  if (accepted && accepted.revision > bundled.revision) {
    try {
      const catalog = parseCatalog(accepted.text);
      if (catalog.revision === accepted.revision) return { catalog, text: accepted.text };
    } catch { /* The bundled snapshot is available if local storage is damaged. */ }
  }
  return { catalog: bundled, text: bundledText };
}

const active = loadCatalog();
export const activeCatalog = active.catalog;

async function sha256(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function checkCatalogUpdate(signal: AbortSignal): Promise<CatalogUpdate | null> {
  if (!globalThis.crypto?.subtle) return null;
  const response = await fetch('/api/algorithm-catalog/snapshot', { signal, cache: 'no-store' });
  if (response.status === 404) return null; // An API from before catalog versioning.
  if (!response.ok) throw Error('Could not check for a catalog update.');
  const text = await response.text();
  const hash = response.headers.get('X-Catalog-Hash');
  if (!hash || hash !== await sha256(text)) throw Error('The catalog download did not match its hash.');
  if (text === active.text) return null;
  const revision = (JSON.parse(text) as CatalogSnapshot).revision;
  if (!Number.isSafeInteger(revision) || revision < 1) throw Error('Invalid catalog revision.');
  if (revision < active.catalog.revision) return null;
  if (revision === active.catalog.revision) throw Error('The server has different content for this catalog revision.');
  parseCatalog(text);
  return { revision, hash, text };
}

export function saveCatalogUpdate(update: CatalogUpdate) {
  const saved = readStored<CatalogUpdate | null>(storageKey, null);
  if (saved && saved.revision > update.revision) {
    try {
      if (parseCatalog(saved.text).revision === saved.revision) return;
    } catch { /* Replace damaged storage with the verified download. */ }
  }
  localStorage.setItem(storageKey, JSON.stringify(update));
}
