import { describe,it,expect } from 'vitest';
import { drillsFor,drillCases,evaluateDrill,prepareDrillCase,drillShuffle,setupMoves,recognitionLabels,permutationLabels } from './drills';
import { trees, type MethodId } from './curriculum';
import { caseState,goalMet } from './learningGoals';
import { emptyLearning, earnLearning } from './learning';
import { knownTechniques,missingTechniques,methodSkills } from './solverTechniques';
import { solverRequest } from './solver';
describe('dedicated drills',()=>{
  for (const method of Object.keys(trees) as MethodId[]) for (const drill of drillsFor(method)) {
    it(`${method}/${drill.id} has verifiable cases and rotated setups`,()=>{
      for (const c of drillCases(drill)) for (const auf of ['', 'U', 'U2', "U'"]) {
        const challenge=prepareDrillCase(c,auf);
        expect(evaluateDrill(challenge,challenge.solution.join(' ')).correct).toBe(true);
        if(drill.recognition) expect([...recognitionLabels,...permutationLabels]).toContain(challenge.answer);
        if(drill.id==='second-block') expect(goalMet(caseState(challenge.solution),'left-block')).toBe(true);
      }
    });
  }
  it('adds three opening turns without breaking the preserved block or the reference',()=>{
    const source=drillCases(drillsFor('roux').find(d=>d.id==='second-block')!)[0];
    const shuffle=drillShuffle(source);
    expect(shuffle).toHaveLength(3);
    const challenge=prepareDrillCase(source,'U',shuffle);
    expect(setupMoves(challenge).slice(0,3)).toEqual(shuffle);
    expect(goalMet(caseState(challenge.solution),'two-blocks')).toBe(false);
    expect(goalMet(caseState(challenge.solution),'left-block')).toBe(true);
    expect(evaluateDrill(challenge,challenge.solution.join(' ')).correct).toBe(true);
    const recognition=drillCases(drillsFor('roux').find(d=>d.recognition)!)[0];
    expect(drillShuffle(recognition)).toEqual([]);
  });
  it('rejects a wrong solution and allows a different valid sequence',()=>{
    const c=drillCases(drillsFor('roux').find(d=>d.id==='second-block')!)[0];
    expect(evaluateDrill(c,'U').correct).toBe(false);
    expect(evaluateDrill(c,c.solution.join(' ')+' U U\'').correct).toBe(true);
  });
  it('awards repeat XP once per attempt without marking a technique learned',()=>{
    const action={type:'exercise' as const,id:'rep-1',skill:'second-block',methodId:'roux',event:'333' as const};
    const first=earnLearning(emptyLearning(),action);
    expect(first.earned).toBe(20);
    expect(first.progress.skills['second-block']).toMatchObject({passed:false,lesson:false,drills:1});
    expect(earnLearning(first.progress,action).earned).toBe(0);
    const repeated=earnLearning(first.progress,{...action,id:'rep-2'});
    expect(repeated.earned).toBeLessThan(20);
    expect(repeated.progress.ledger.at(-1)).toMatchObject({source:'drill',methodId:'roux',skillId:'second-block',attemptId:'rep-2',repeat:true});
  });
});
describe('learned solver techniques',()=>{
  it('uses passed skills only and permits either first-block route',()=>{
    const p=emptyLearning();
    for (const id of methodSkills.roux!) p.skills[id]={lesson:true,drills:1,passed:true};
    p.skills['loading-spot']={lesson:true,drills:1,passed:false};
    expect(missingTechniques('roux',p)).toEqual(['loading-spot']);
    p.skills['two-lines']={lesson:true,drills:1,passed:true};
    expect(missingTechniques('roux',p)).toEqual([]);
    expect(knownTechniques(p)).not.toContain('loading-spot');
    expect(solverRequest('state',3,'roux',knownTechniques(p)).solver.known_techniques).toEqual(knownTechniques(p));
    expect(solverRequest('state',3,'roux').solver).not.toHaveProperty('known_techniques');
  });
});
