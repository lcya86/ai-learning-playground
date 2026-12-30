export const width = 320;
export const height = 192;
export const halfTile = [16, 8];
const origin = [140, 53];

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
  const elapsed = Math.max(0, now - receivedAt);
  const time = Math.max(0, motion.remainingMs - elapsed);
  const step = Math.max(0, Math.min(path.length, path.length - time / 160));
  const whole = Math.floor(step);
  const from = tiles[whole];
  const to = tiles[whole + 1] ?? from;
  const fraction = step - whole;
  return [from[0] + (to[0] - from[0]) * fraction, from[1] + (to[1] - from[1]) * fraction];
}
