import { skills } from './curriculum';
import type { LearningProgress } from './learning';
import type { SolverMethod } from './solver';
export const methodSkills: Partial<Record<SolverMethod, string[]>> = {
  beginner: ['white-cross','white-corners','middle-edges','yellow-cross','sune','j-perm','beginner-finish'],
  roux: ['slice-turns','first-block','second-block','sune','j-perm','roux-arrow','roux-lr','roux-finish'],
};
export const knownTechniques = (progress: LearningProgress) => Object.keys(progress.skills).filter(id => progress.skills[id].passed);
export function missingTechniques(method: SolverMethod, progress: LearningProgress) {
  const known = knownTechniques(progress);
  const missing = (methodSkills[method] ?? []).filter(id => !known.includes(id));
  if (method === 'roux' && !known.includes('loading-spot') && !known.includes('two-lines')) missing.unshift('loading-spot');
  return missing;
}
export const techniqueTitle = (id: string) => skills[id]?.title ?? id;
