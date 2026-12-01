import { readableMoves } from './notation';
import { activeCatalog as catalog } from './catalogSnapshot';
import { skills, trees, type MethodId } from './curriculum';
import { inverse, applyMove } from './cube';
import { cubiesToFacelets } from './facelets';
import { caseState, goalMet, parseLearningMoves, type Goal } from './learningGoals';
export type Drill = { id: string; title: string; method: MethodId; skill: string; recognition?: boolean };
export type DrillCase = { id: string; solution: string[]; goal: Goal; prompt: string; answer?: string; options?: string[]; allowed?: string; skill?: string; target?: [number,number,number] };
export const recognitionLabels = catalog.sets.find(set => set.id === 'cmll')!.sections.map(section => section.name);
export const permutationLabels = ['All corners match','Headlights','No headlights'];
export const drillsFor = (method: MethodId): Drill[] => [
  ...(method === 'roux' ? [{ id:'cmll-recognition',title:'Two-look CMLL recognition',method,skill:'sune',recognition:true }, { id:'second-block',title:'Second-block pairing',method,skill:'second-block' }] : []),
  ...trees[method].nodes.filter(n => skills[n.id]?.cases.length && !(method === 'roux' && n.id === 'second-block')).map(n => ({id:n.id,title:skills[n.id].title,method,skill:n.id})),
];
export function drillCases(drill: Drill): DrillCase[] {
  if (drill.recognition) {
    const orientation: DrillCase[] = catalog.algorithms.filter(a => a.memberships.some(m => m.set_id === 'cmll')).map(a => {
      const family = a.memberships.find(m => m.set_id === 'cmll')!.section_ids[0];
      const label = catalog.sets.find(s => s.id === 'cmll')!.sections.find(s => s.id === family)!.name;
      return { id:a.id,solution:readableMoves(a.variations[0].moves),goal:'top-corners',prompt:'Which corner-orientation family?',answer:label,options:recognitionLabels,skill:'sune' };
    });
    const swaps = catalog.algorithms.filter(a => a.memberships.some(m => m.set_id === '2-look-cmll' && m.section_ids.includes('corner-permutation')));
    const permutation: DrillCase[] = [...swaps.map(a => readableMoves(a.variations[0].moves)), ['U']].map((solution, i) => {
      const facelets = cubiesToFacelets(caseState(solution));
      const headlights = [9,18,36,45].filter(f => facelets[f] === facelets[f+2]).length;
      return {id:`permutation-${i}`, solution, goal:'top-corners', prompt:'Which corner-permutation case?',
        answer:headlights === 4 ? 'All corners match' : headlights ? 'Headlights' : 'No headlights',
        options:permutationLabels, skill:'j-perm'};
    });
    // Alternate looks with equal weight rather than burying permutation among 42 orientation cases.
    return [...orientation,...Array.from({length:orientation.length},(_,i)=>permutation[i%permutation.length])];
  }
  if (drill.id === 'second-block') return ["R U R'", "R U' R'", "R' U R", "R' U2 R", "R U' R' U R U R'", "M U R U' R' M'", "R' U R U2 R U' R'", "R U2 R' M' U M"].map((s,i) => ({id:`sb-${i}`,solution:s.split(' '),goal:'two-blocks',prompt:'Restore the right block. Preserve the left block.'}));
  return skills[drill.skill].cases.map((c,i) => ({...c,id:`${drill.id}-${i}`,prompt:c.label}));
}
export function drillShuffle(c: DrillCase): string[] {
  const faces = c.goal === 'left-square' || c.goal === 'left-block' || c.goal === 'two-blocks'
    ? ['U', 'R']
    : c.goal === 'edge' || c.goal === 'cross' || c.goal === 'bottom-layer'
      ? ['U', 'R', 'L', 'F', 'B'] : [];
  if (!faces.length) return [];
  for (let attempt = 0; attempt < 8; attempt++) {
    const shuffle: string[] = [];
    for (let i = 0; i < 3; i++) {
      const choices = faces.filter(face => face !== shuffle.at(-1)?.[0]);
      const face = choices[Math.floor(Math.random() * choices.length)];
      shuffle.push(face + ['', "'", '2'][Math.floor(Math.random() * 3)]);
    }
    const state = caseState([...c.solution, ...inverse(shuffle)]);
    if (!goalMet(state, c.goal, c.target)) return shuffle;
  }
  return [];
}

export function prepareDrillCase(c: DrillCase, auf = '', shuffle: string[] = []): DrillCase {
  // Keep the setup and reference exact inverses, including the three opening turns.
  const solution = [...(auf ? [auf] : []), ...c.solution, ...inverse(shuffle)];
  return {...c, solution};
}
export const setupMoves = (c: DrillCase) => inverse(c.solution);
export function evaluateDrill(c: DrillCase, answer: string) {
  const moves = parseLearningMoves(answer);
  return { correct:goalMet(moves.reduce((state,m) => applyMove(state,m),caseState(c.solution)),c.goal,c.target), turns:moves.filter(m => !/^[xyz]/.test(m)).length, reference:c.solution.filter(m => !/^[xyz]/.test(m)).length };
}
