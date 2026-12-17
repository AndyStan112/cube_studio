import { describe, expect, it } from "vitest";
import { matchScan, scanIssue, suggestedCalibration, type EdgeAnswer, type RGB } from "./cameraInput";
import { detectFace, stickerColor, type PixelImage } from "./cameraVision";
import { FACE_ORDER, validateFacelets } from "./facelets";

// The six faces, as captured, from the 2026-12-17 scan that stayed on "Tilt the
// yellow face slightly". White is around yellow's red edge in every photo.
const captured = ["BBBRUUFFF", "RRDRRDRRD", "RUUFFFDDL", "FFFDDLBBB", "LLULLULLU", "DDLBBBRUU"];
const color = (letter: string) => suggestedCalibration.colors[FACE_ORDER.indexOf(letter)];
const faces = captured.map(face => [...face].map(color));
const U = 0, D = 3, L = 4, bottom = 2;
const match = (answers: EdgeAnswer[] = [], neighbors: (RGB | null)[][] = []) =>
  matchScan(faces, 3, [suggestedCalibration], true, neighbors, answers);

describe("edge question for an ambiguous scan", () => {
  it("asks instead of guessing between the two legal cubes", () => {
    expect(match()).toEqual([]);
    const issue = scanIssue(faces, 3, [suggestedCalibration]);
    expect(issue.kind).toBe("orientation");
    expect(issue.question).toBeDefined();
    expect(issue.question!.colors).toHaveLength(2);
    expect(issue.faces).toContain(issue.question!.face);
  });
  it("resolves the cube from the white sticker visible in the photos", () => {
    const white = match([{face: U, side: bottom, color: D}])[0]?.value;
    const blue = match([{face: U, side: bottom, color: L}])[0]?.value;
    expect(() => validateFacelets(white!)).not.toThrow();
    expect(() => validateFacelets(blue!)).not.toThrow();
    expect(white).not.toBe(blue);
  });
  it("resolves every offered answer to a different legal cube", () => {
    const {face, side, colors} = scanIssue(faces, 3, [suggestedCalibration]).question!;
    const values = colors.map(color => match([{face, side, color}])[0]?.value);
    expect(values.every(Boolean)).toBe(true);
    expect(new Set(values).size).toBe(colors.length);
  });
  it("lets the answer outrank misread side evidence", () => {
    const neighbors: (RGB | null)[][] = captured.map(() => [null, null, null, null]);
    neighbors[U][bottom] = color("L");
    expect(match([{face: U, side: bottom, color: D}], neighbors)[0]?.value)
      .toBe(match([{face: U, side: bottom, color: D}])[0]?.value);
  });
  it("rejects an answer no legal cube allows", () => {
    expect(match([{face: U, side: bottom, color: 1}])).toEqual([]);
  });
  it("asks nothing about symmetric faces whose edges look the same", () => {
    const solid = [..."URFDLB"].map(letter => Array(9).fill(color(letter)) as RGB[]);
    expect(scanIssue(solid, 3, [suggestedCalibration]).question).toBeUndefined();
  });
});

describe("orange side evidence", () => {
  // A flat red-topped cube face with one uniform surface around it.
  function scene(surface: RGB): PixelImage {
    const width = 300, height = 300, data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const column = Math.floor((x - 75) / 50), row = Math.floor((y - 75) / 50);
      const inside = column >= 0 && column < 3 && row >= 0 && row < 3;
      const groove = inside && [(x - 75) % 50, (y - 75) % 50].some(at => at < 3 || at > 46);
      const rgb = !inside ? surface : groove ? [20, 20, 20] : color("U");
      data.set([...rgb, 255], (y * width + x) * 4);
    }
    return {width, height, data};
  }
  it("ignores shadowed desk wood that shares the orange hue", () => {
    const wood: RGB = [131, 74, 32]; // Accepted as orange in the reported scan.
    expect(stickerColor(wood)).toBe(5);
    const detection = detectFace(scene(wood), 3);
    expect(detection).not.toBeNull();
    expect(detection!.neighbors!.filter(Boolean)).toEqual([]);
  });
  it("keeps a well-lit orange sticker", () => {
    const detection = detectFace(scene([205, 95, 50]), 3);
    expect(detection!.neighbors!.filter(Boolean).length).toBeGreaterThan(0);
  });
});
