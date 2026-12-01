import { useEffect, useRef, useState, type ReactNode } from 'react';
import { readStored, writeStored } from '../lib/offline';
import Sheet from './Sheet';
import './Tutorial.css';

export type TutorialStep = { title: string; content: ReactNode };

export function useTutorial(key: string, active = true, autoOpen = true) {
  const [seen, setSeen] = useState(() => readStored(key, false));
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!active) setOpen(false);
    else if (!seen && autoOpen) setOpen(true);
  }, [active, autoOpen, seen]);
  return {
    open: active && open,
    show: () => setOpen(true),
    close: () => {
      writeStored(key, true);
      setSeen(true);
      setOpen(false);
    },
  };
}

export default function Tutorial({ title, steps, onClose }: {
  title: string; steps: readonly TutorialStep[]; onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [index]);

  const last = index === steps.length - 1;
  function goTo(next: number) {
    moved.current = true;
    setIndex(next);
  }
  return <Sheet title={title} onClose={onClose}>
    <div className="tutorial">
      <div className="tutorial-progress" role="progressbar" aria-label="Tutorial progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={index + 1}>
        {steps.map((step, i) => <i key={step.title} className={i <= index ? 'is-done' : ''}/>)}
      </div>
      <h3 ref={heading} tabIndex={-1}>{steps[index].title}</h3>
      <div className="tutorial-content" key={index}>{steps[index].content}</div>
      <div className="tutorial-navigation">
        <button className="text-button" disabled={index === 0} onClick={() => goTo(index - 1)}>Back</button>
        <span aria-hidden="true">{index + 1}/{steps.length}</span>
        <button className="button" onClick={() => last ? onClose() : goTo(index + 1)}>{last ? 'Done' : 'Next'}</button>
      </div>
    </div>
  </Sheet>;
}
