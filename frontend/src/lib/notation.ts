import type { CubeSize } from './cube';
import { moveDescription } from './teaching';

const middleSlices: Record<string, [string, boolean]> = {
  L: ['M', false], R: ['M', true],
  D: ['E', false], U: ['E', true],
  F: ['S', false], B: ['S', true],
};

export function readableMove(move: string, size: CubeSize = 3) {
  const match = /^(\d+)([RLUDFB])(2|')?$/.exec(move);
  if (!match || size % 2 === 0 || Number(match[1]) !== (size + 1) / 2) return move;
  const [slice, reverse] = middleSlices[match[2]];
  const suffix = match[3] ?? '';
  return slice + (reverse && suffix !== '2' ? (suffix ? '' : "'") : suffix);
}

export function readableMoves(sequence: string, size: CubeSize = 3) {
  return sequence.trim().split(/\s+/).filter(Boolean).map(move => readableMove(move, size));
}

export function describeMove(move: string) {
  if (/^[MES](2|')?$/.test(move)) return moveDescription(move);
  const rotation = /^([xyz])(2|')?$/.exec(move);
  if (rotation) {
    const face = { x: "right", y: "upper", z: "front" }[rotation[1] as "x" | "y" | "z"];
    const turn = rotation[2] === "2" ? "180°" : rotation[2] === "'" ? "90° counterclockwise" : "90° clockwise";
    return `Rotate the whole cube ${turn}, looking directly at the ${face} face (the same direction as a ${face} face turn).`;
  }
  const match = /^(\d+)?([RLUDFB])(w)?(2|')?$/.exec(move);
  if (!match) return `Unknown move: ${move}`;
  const [, prefix, face, wide, suffix] = match;
  const faces: Record<string, string> = {
    R: "right", L: "left", U: "upper", D: "bottom", F: "front", B: "back",
  };
  const target = wide
    ? `outer ${prefix || "2"} layers together from the ${faces[face]} face`
    : prefix
      ? `layer ${prefix} from the ${faces[face]} face only`
      : `${faces[face]} face`;
  return `Turn the ${target} ${suffix === "2" ? "180°" : suffix === "'" ? "90° counterclockwise" : "90° clockwise"}, looking directly at that face.`;
}
