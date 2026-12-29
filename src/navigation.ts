export type Cell = readonly [number, number];
export type MapGrid = { size: Cell; walls: readonly Cell[]; stations: readonly { at: Cell }[] };
export type Motion = { seq: number; cell: Cell; path: Cell[]; startedAt: number; target?: Cell };
export const stepMs = 160;
export const sameCell = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];
export const inGrid = (cell: unknown, size: Cell): cell is Cell =>
  Array.isArray(cell) && cell.length === 2 && cell.every((value, axis) => Number.isInteger(value) && value >= 0 && value < size[axis]);
const key = ([x, y]: Cell) => `${x},${y}`;

export function pathsFrom(grid: MapGrid, from: Cell) {
  const blocked = new Set([...grid.walls, ...grid.stations.map(station => station.at)].map(key));
  const paths = new Map<string, Cell[]>();
  if (!inGrid(from, grid.size) || blocked.has(key(from))) return paths;
  const queue: Cell[] = [from];
  paths.set(key(from), []);
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const cell = queue[cursor];
    const [x, y] = cell;
    const next: Cell[] = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]];
    for (const tile of next) {
      if (!inGrid(tile, grid.size) || blocked.has(key(tile)) || paths.has(key(tile))) continue;
      paths.set(key(tile), [...paths.get(key(cell))!, tile]);
      queue.push(tile);
    }
  }
  return paths;
}

export function route(grid: MapGrid, from: Cell, to: Cell) {
  return pathsFrom(grid, from).get(key(to));
}

export function motionView(motion: Motion, now: number) {
  const remainingMs = Math.max(0, motion.path.length * stepMs - Math.max(0, now - motion.startedAt));
  const { seq, cell, path } = motion;
  return remainingMs ? { seq, cell, path, remainingMs } : { seq, cell: path.at(-1) ?? cell, path: [], remainingMs: 0 };
}
