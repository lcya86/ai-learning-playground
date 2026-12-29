export const width = 920;
export const height = 560;
export const halfTile = [46, 23];
const origin = [406, 143];

export function project([x, y]) {
  return [origin[0] + (x - y) * halfTile[0], origin[1] + (x + y) * halfTile[1]];
}

export function unproject([x, y]) {
  const a = (x - origin[0]) / halfTile[0];
  const b = (y - origin[1]) / halfTile[1];
  return [Math.round((a + b) / 2), Math.round((b - a) / 2)];
}

export function positionAt(motion, receivedAt, now) {
  const { cell, path } = motion;
  if (!path.length) return cell;
  const tiles = [cell, ...path];
  const time = Math.max(0, motion.remainingMs - (now - receivedAt));
  const step = Math.min(path.length, path.length - time / 160);
  const whole = Math.floor(step);
  const from = tiles[whole];
  const to = tiles[whole + 1] ?? from;
  const fraction = step - whole;
  return [from[0] + (to[0] - from[0]) * fraction, from[1] + (to[1] - from[1]) * fraction];
}
