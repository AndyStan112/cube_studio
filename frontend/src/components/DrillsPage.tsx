import PageTutorial, { tutorialKey } from './PageTutorials';
import { useTutorial } from './Tutorial';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, RotateCcw, BookOpen, Check, Info } from 'lucide-react';
import { drillsFor, drillCases, evaluateDrill, prepareDrillCase, drillShuffle, setupMoves, type Drill, type DrillCase } from '../lib/drills';
import { trees, type MethodId } from '../lib/curriculum';
import { caseState } from '../lib/learningGoals';
import { readStored } from '../lib/offline';
import { drillReward, type LearningProgress, type LearningAction } from '../lib/learning';
import LearningCube from './LearningCube';
import MovePad from './MovePad';
import './LearningPage.css';
import './DrillsPage.css';
const noMoves: string[] = [];

type Props = { progress: LearningProgress; award: (a: LearningAction) => number; initialDrill?: string; active: boolean; onLearn: () => void };
export default function DrillsPage({progress,award,initialDrill,onLearn,active}: Props) {
  const [method,setMethod] = useState<MethodId>(() => {const saved=readStored<string>('cube-studio-learning-path-v1','beginner');return initialDrill ? 'roux' : saved in trees ? saved as MethodId : 'beginner';});
  const [drill,setDrill] = useState<Drill | null>(null);
  const tutorial = useTutorial(tutorialKey('drills'), active && !drill, !initialDrill);
  const [challenge,setChallenge] = useState<DrillCase | null>(null);
  const initialState = useMemo(() => challenge ? caseState(challenge.solution) : undefined, [challenge]);
  const target = useMemo(() => challenge?.target ? [challenge.target] : undefined, [challenge]);
  const [attempt,setAttempt] = useState('');
  const [answer,setAnswer] = useState(''), [feedback,setFeedback] = useState(''), [done,setDone] = useState(false), [revealed,setRevealed] = useState(false);
  const [count,setCount] = useState(0), [xp,setXp] = useState(0), [play,setPlay] = useState(false);
  const settled = useRef(false);
  const startTime = useRef(0);
  const session = useRef(crypto.randomUUID());
  const historyPushed = useRef(false);
  useEffect(() => {
    if (!active) return;
    const back = (event: PopStateEvent) => {if (event.state?.cubeDrill !== session.current) {setDrill(null);setChallenge(null);historyPushed.current=false;}};
    window.addEventListener('popstate',back);
    return () => window.removeEventListener('popstate',back);
  },[active]);
  const [elapsed,setElapsed] = useState<number | null>(null);
  function next(selected: Drill, repeat?: DrillCase) {
    if (!historyPushed.current) {history.pushState({...history.state,cubeDrill:session.current},'');historyPushed.current=true;}
    const cases = drillCases(selected);
    const pool = cases.filter(c => c.id !== challenge?.id);
    const source = (pool.length ? pool : cases)[Math.floor(Math.random() * (pool.length || cases.length))];
    const vary = !selected.recognition && selected.skill !== "cross-planning";
    const picked = repeat ?? prepareDrillCase(source, ['', 'U', 'U2', "U'"][Math.floor(Math.random() * 4)], vary ? drillShuffle(source) : []);
    setDrill(selected);setChallenge(picked);setAttempt(crypto.randomUUID());setAnswer('');setFeedback('');setDone(false);setRevealed(false);setPlay(false);setElapsed(null);settled.current=false;startTime.current=performance.now();
  }
  useEffect(() => { if (initialDrill) { const selected=drillsFor('roux').find(d => d.id===initialDrill); if(selected)next(selected); } }, [initialDrill]);
  function submit(value?: string) {
    if (!drill || !challenge || settled.current) return;
    try {
      const selfReported = value === undefined;
      const result = selfReported ? {correct:!drill.recognition,turns:0,reference:0} : drill.recognition ? {correct:value===challenge.answer,turns:0,reference:0} : evaluateDrill(challenge,value);
      if (!result.correct) {setFeedback(drill.recognition ? challenge.skill === 'j-perm' ? 'Try again. Compare the two corner stickers on each side.' : 'Try again. Check only the yellow corner stickers.' : 'The target is not restored yet. Check the preserved pieces too.');return;}
      settled.current=true;setDone(true);setElapsed((performance.now()-startTime.current)/1000);
      const earned = revealed ? 0 : award({type:'exercise',id:attempt,skill:challenge.skill ?? drill.skill,methodId:drill.method,event:'333',drillId:drill.id,caseId:challenge.id,turns:drill.recognition || selfReported ? undefined : result.turns,durationMs:Math.round(performance.now()-startTime.current)});
      if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
      setCount(c=>c+1);setXp(x=>x+earned);
      setFeedback(selfReported ? (earned ? `+${earned} XP` : 'Practice complete') : drill.recognition ? `${challenge.answer} · ${earned ? '+'+earned+' XP' : 'Practice complete'}` : `${result.turns} turns · reference ${result.reference}${result.turns < result.reference ? ' · shorter solution' : ''} · ${earned ? '+'+earned+' XP' : 'Practice complete'}`);
    } catch(e) {setFeedback((e as Error).message);}
  }
  const finish = () => {if(history.state?.cubeDrill === session.current)history.back();else {setDrill(null);setChallenge(null);historyPushed.current=false;}};
  return <section className="drills-page">
    {drill && challenge ? <>
      <header className="drill-header"><button className="icon-button" aria-label="Back to drills" onClick={finish}><ArrowLeft size={22}/></button><h2>{drill.title}</h2><span>{count} reps · {xp} XP</span></header>
      <p className="drill-prompt">{challenge.prompt}</p>
      {active && <LearningCube key={`${attempt}:${play}`} moves={play ? challenge.solution : noMoves} initialState={initialState} target={target} autoPlay={play} label="Drill case" />}
      {!drill.recognition && <div className="drill-setup"><span>Set up from solved</span><p>{setupMoves(challenge).join(' ')}</p></div>}
      {drill.recognition ? <div className="drill-answers" style={{gridTemplateColumns:`repeat(${Math.min(challenge.options!.length,4)},minmax(0,1fr))`}} role="group" aria-label="Corner family">{challenge.options!.map(label => <button key={label} disabled={done} onClick={() => submit(label)}>{label}</button>)}</div> : !done && <form onSubmit={event => {event.preventDefault();submit(answer);}}>
        <div className="drill-entry-heading">
          <label htmlFor="drill-answer">Your solution</label>
          <button className="text-button" type="button" onClick={() => submit()}><Check size={18}/>I did it</button>
        </div>
        <input id="drill-answer" value={answer} onChange={event => setAnswer(event.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="R U R′ …"/>
        <MovePad faces={challenge.allowed ? ['M', 'U'] : [...new Set(['R', 'L', 'U', 'F', 'B', 'D', ...challenge.solution.map(move => move.replace(/[2']$/, ''))])]} onMove={move => {
          setAnswer(value => `${value} ${move}`.trim());
          setFeedback('');
        }}/>
        <button className="button" disabled={!answer.trim()}>Check solution</button>
      </form>}
      <p className={`drill-feedback${done ? ' success' : ''}`} role="status">{done && <Check size={18}/>} {feedback}{done && elapsed !== null ? ` · ${elapsed.toFixed(1)} s` : ''}</p>
      {revealed && <div className="drill-reference"><strong>{drill.recognition ? challenge.answer : 'Reference solution'}</strong><p>{challenge.solution.join(' ')}</p><button className="text-button" onClick={()=>setPlay(true)}>Play solution</button></div>}
      <div className="drill-actions">{done ? <><button className="icon-button" aria-label="Repeat this case" onClick={()=>next(drill,challenge)}><RotateCcw size={20}/></button><button className="button" onClick={()=>next(drill)}>Next case</button></> : <><button className="text-button" onClick={()=>{setRevealed(true);setFeedback('Reference shown · this attempt earns no XP.');}}>Show reference</button><button className="text-button" onClick={()=>next(drill)}>Skip case</button></>}</div>
    </> : <>
      {tutorial.open && <PageTutorial page="drills" onClose={tutorial.close}/>}
      <div className="drill-list-toolbar"><div className="drill-methods" role="group" aria-label="Drill method">{(Object.keys(trees) as MethodId[]).map(id=><button key={id} aria-pressed={method===id} onClick={()=>setMethod(id)}>{trees[id].title}</button>)}</div><button className="icon-button" aria-label="Drills tutorial" onClick={tutorial.show}><Info size={21}/></button></div>
      <div className="drill-list">{drillsFor(method).map(d => <div className="drill-row" key={d.id}><div><h2>{d.title}</h2><span>{d.recognition ? 'Orientation + permutation' : d.id==='second-block' ? 'Pairing · preserve both blocks' : `${drillCases(d).length} cases`} · {d.recognition ? '+5–20 XP' : `+${drillReward(progress.skills[d.skill]?.drills ?? 0)} XP`}{progress.skills[d.skill]?.passed ? ' · Learned' : ''}{progress.ledger.some(e=>e.drillId===d.id) ? ` · ${progress.ledger.filter(e=>e.drillId===d.id).length} reps` : ''}</span></div><button className="button" onClick={()=>{setCount(0);setXp(0);next(d);}}>Start</button></div>)}</div>
      <button className="text-button" onClick={onLearn}><BookOpen size={18}/> Learn techniques</button>
      {!drillsFor(method).length && <p>No drills available for this method yet.</p>}
    </>}
  </section>;
}
