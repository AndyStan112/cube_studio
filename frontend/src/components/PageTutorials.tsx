import { lazy, Suspense, useState, type ReactNode } from 'react';
import { BarChart3, BookOpen, Box, Camera, Check, CirclePlay, Cloud, Contrast, Eye, GraduationCap, Layers3, ListFilter, LockKeyhole, PanelsTopLeft, RotateCcw, Settings2, SkipBack, SkipForward, SlidersHorizontal, Smartphone, Target, Video, type LucideIcon } from 'lucide-react';
import Tutorial, { type TutorialStep } from './Tutorial';
import { describeMove } from '../lib/notation';
import MovePad from './MovePad';

const Cube = lazy(() => import('./Cube'));
const moves = ['R', 'U', "R'"];

function Icons({ items }: { items: [LucideIcon, string][] }) {
  return <div className="tutorial-icons tutorial-icons-examples">
    {items.map(([Icon, label]) => <span key={label}><Icon size={34} aria-hidden="true"/><small>{label}</small></span>)}
  </div>;
}

function step(title: string, items: [LucideIcon, string][], caption: string): TutorialStep {
  return { title, content: <><Icons items={items}/><p>{caption}</p></> };
}

function PlaybackExample() {
  const [index, setIndex] = useState(0);
  return <>
    <div className="timer-tour-cube"><Suspense fallback={<Box size={42}/>}>
      <Cube moves={moves} step={index} transparent={false} maskIrrelevant={false} focus="all"/>
    </Suspense></div>
    <div className="tutorial-move-example" role="group" aria-label="Example algorithm moves">
      {moves.map((move, i) => <button key={i} className="tool-button" aria-label={`Play through move ${i + 1}: ${move}`} title={describeMove(move)} aria-pressed={index === i + 1} onClick={() => setIndex(i + 1)}>{move}</button>)}
    </div>
    <p>Tap a move to jump to it. A prime (′) reverses the turn. A 2 makes it a half turn.</p>
  </>;
}

function MoveEntryExample() {
  const [answer, setAnswer] = useState<string[]>([]);
  return <>
    <output className="tutorial-answer" aria-label="Example solution">{answer.join(' ') || '—'}</output>
    <div className="tutorial-move-example">
      <MovePad faces={['R', 'U']} onMove={move => setAnswer(value => [...value.slice(-5), move])}/>
      <button className="icon-button" disabled={!answer.length} aria-label="Clear example solution" onClick={() => setAnswer([])}><RotateCcw size={20}/></button>
    </div>
    <p>Tap turns to enter your solution. Try <strong>R U R′</strong>.</p>
  </>;
}

function StageExample() {
  const [stage, setStage] = useState(1);
  const [move, setMove] = useState(0);
  function openStage(index: number) {
    setStage(index);
    setMove(0);
  }
  return <>
    <div className="tutorial-controls tutorial-stage-example" role="group" aria-label="Example stage navigation">
      <button className="icon-button" aria-label="Restart example solve" onClick={() => openStage(1)}><RotateCcw size={20}/></button>
      <button className="icon-button" aria-label="Previous example stage" disabled={stage === 1} onClick={() => openStage(stage - 1)}><SkipBack size={20}/></button>
      <span>Stage {stage}/3</span>
      <button className="icon-button" aria-label="Next example stage" disabled={stage === 3} onClick={() => openStage(stage + 1)}><SkipForward size={20}/></button>
    </div>
    <div className="tutorial-controls" role="group" aria-label="Example stage moves">
      <button className="icon-button" aria-label="Restart example stage" onClick={() => setMove(0)}><RotateCcw size={20}/></button>
      <button className="icon-button" aria-label="Previous example move" disabled={move === 0} onClick={() => setMove(move - 1)}><SkipBack size={20}/></button>
      <span>Move {move}/3</span>
      <button className="icon-button" aria-label="Next example move" disabled={move === 3} onClick={() => setMove(move + 1)}><SkipForward size={20}/></button>
    </div>
    <p>Use the top row for stages and the lower row for moves in the current stage. Try both resets.</p>
  </>;
}

const sampleTimes = ['24.18', '22.36', '23.05', '20.91'];
const samplePoints = [[16, 18], [88, 42], [160, 32], [232, 60]];

function TrendExample() {
  const [index, setIndex] = useState(0);
  return <>
    <svg className="tutorial-trend" viewBox="0 0 248 78" role="img" aria-label="Example solve times trending down">
      <polyline points={samplePoints.join(' ')} fill="none" stroke="var(--text-muted)" strokeWidth="2"/>
      {samplePoints.map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i === index ? 6 : 3} fill={i === index ? 'var(--green)' : 'var(--text-muted)'}/>)}
    </svg>
    <div className="chart-inspector tutorial-chart">
      <input type="range" min={0} max={sampleTimes.length - 1} value={index} aria-label="Inspect example solve"
        aria-valuetext={`Solve ${index + 1}, ${sampleTimes[index]} seconds`} onChange={event => setIndex(Number(event.target.value))}/>
      <output aria-live="polite">Solve {index + 1} · {sampleTimes[index]} s</output>
    </div>
    <p>Drag the slider to inspect a solve. Times include +2 penalties.</p>
    <small>Ao5 and Ao12 drop the best and worst attempt. Two DNFs make the average a DNF.</small>
  </>;
}

const tutorials = {
  learn: [
    step('Choose a learning path', [[PanelsTopLeft, 'Learning path'], [Layers3, 'Skill map']], 'Pick a method, then tap a skill on its map.'),
    step('Practise a skill', [[BookOpen, 'Lesson'], [Target, 'Exercises'], [Check, 'Test']], 'Watch a lesson, try its exercises, then pass the test.'),
    step('Unlock the next skill', [[LockKeyhole, 'Prerequisites'], [GraduationCap, 'Next skill']], 'Follow the connectors. Tap a locked skill to see what unlocks it. Progress is stored on this device.'),
  ],
  algorithms: [
    step('Find a case', [[ListFilter, 'Choose algorithm'], [Layers3, 'Set and section']], 'Filter by set and section, then choose a case. Select a variation when one is available.'),
    {title: 'Try stepping through a case', content: <PlaybackExample/>},
    step('Inspect the case', [[RotateCcw, 'Reset view'], [Eye, 'See-through'], [Contrast, 'Focus stickers']], 'Drag the cube to orbit or pinch to zoom. Reset view returns to the starting angle.'),
  ],
  solver: [
    step('Choose how to solve', [[BookOpen, 'Guided'], [CirclePlay, 'Automatic']], 'Guided solutions teach a method in stages and require a connection. Automatic solutions give you a move sequence.'),
    step('Enter your cube', [[Camera, 'Live scan'], [Video, 'Upload video'], [Settings2, 'Input options']], 'Scan all six faces and review the result. Input options also offers sticker editors and text entry.'),
    {title: 'Try the guided controls', content: <StageExample/>},
  ],
  drills: [
    step('Pick a drill', [[Layers3, 'Method'], [Target, 'Start']], 'Pick a method and start a drill. Use the setup sequence on a solved cube to practise with your own cube.'),
    {title: 'Try the move pad', content: <MoveEntryExample/>},
    step('Finish a repetition', [[Check, 'I did it'], [CirclePlay, 'Show reference']], 'Check your entered moves or tap I did it after a physical solve. Showing the reference skips XP for that attempt.'),
  ],
  stats: [
    step('Choose which solves to review', [[SlidersHorizontal, 'Filters'], [Box, 'Category and cube']], 'Use Filters to narrow the results by category, session, cube, or method.'),
    {title: 'Try inspecting a solve', content: <TrendExample/>},
    step('Compare your practice', [[BarChart3, 'Distribution'], [PanelsTopLeft, 'Activity']], 'Distribution groups completed times. Activity counts attempts by week, including DNFs.'),
  ],
  settings: [
    step('Set your defaults', [[Settings2, 'Preferences'], [Box, 'Default cube']], 'Choose your inspection, cube, method, and solver preferences.'),
    step('Set up a cube profile', [[Box, 'Cubes'], [Camera, 'Color profiles']], 'Create a profile for a cube. Link a saved color profile if that cube needs one for scanning.'),
    step('Know where your data lives', [[Smartphone, 'On this device'], [Cloud, 'Signed-in solve history']], 'Settings, sessions, learning, saved scrambles, and calibrations stay on this device. Signed-in solve history also saves online.'),
  ],
} satisfies Record<string, TutorialStep[]>;

export type TutorialPage = keyof typeof tutorials;

const titles: Record<TutorialPage, string> = {
  learn: 'Learn', algorithms: 'Algorithms', solver: 'Solver', drills: 'Drills', stats: 'Statistics', settings: 'Settings',
};

export function tutorialKey(page: TutorialPage) {
  return `cube-studio-${page}-tutorial-v1`;
}

export default function PageTutorial({ page, onClose, extra }: { page: TutorialPage; onClose: () => void; extra?: ReactNode }) {
  const steps: readonly TutorialStep[] = tutorials[page];
  const last = steps.at(-1)!;
  return <Tutorial title={`${titles[page]} quick start`} onClose={onClose}
    steps={extra ? [...steps.slice(0, -1), { ...last, content: <>{last.content}{extra}</> }] : steps}/>;
}
