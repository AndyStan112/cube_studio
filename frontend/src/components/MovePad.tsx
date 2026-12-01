import { moveDescription } from '../lib/teaching';
import './MovePad.css';

const faceTurns = ['R', 'L', 'U', 'F', 'B', 'D'];

export default function MovePad({ faces = faceTurns, disabled, onMove }: {
  faces?: string[];
  disabled?: boolean;
  onMove: (move: string) => void;
}) {
  return <div className="move-pad" role="group" aria-label="Add a turn">
    {faces.flatMap(face => ['', "'", '2'].map(suffix => face + suffix)).map(move =>
      <button key={move} type="button" title={moveDescription(move)} disabled={disabled}
        onClick={() => onMove(move)}>{move}</button>
    )}
  </div>;
}
