import { diamond, polygon, rect, stroke } from "/scene-environment.js";

export function drawShadow(ctx, x, y, size, direction = 1) {
  const offset = Math.round(size / 4) * direction;
  polygon(ctx, diamond(x + offset, y + 2, size + 3, Math.max(2, Math.round(size * 0.39))), "#14162642");
  polygon(ctx, diamond(x, y + 1, size - 1, Math.max(2, Math.round(size * 0.27))), "#11182779");
}

export function drawObjectLight(ctx, x, y, states) {
  if (states.light) {
    polygon(ctx, diamond(x, y + 1, 31, 13), "#fdb45b21");
    polygon(ctx, diamond(x, y + 1, 23, 9), "#ffd4872b");
    polygon(ctx, diamond(x, y + 1, 13, 5), "#ffdc8c40");
    polygon(ctx, [[x - 4, y - 22], [x + 4, y - 22], [x + 18, y + 2], [x - 18, y + 2]], "#ffd38d45");
  }
  if (states.bloom) {
    for (const [dx, dy] of [[-11, -23], [10, -26], [7, -16]]) {
      rect(ctx, x + dx - 1, y + dy, 3, 1, "#f9d2aa");
      rect(ctx, x + dx, y + dy - 1, 1, 3, "#f8e2b8");
    }
  }
}

function body(ctx, outline, top, shade, boot, pose) {
  const lift = Math.sign(pose);
  rect(ctx, -7, -13, 14, 9, outline);
  rect(ctx, -5, -12, 10, 7, top);
  rect(ctx, 2, -12, 3, 7, shade);
  rect(ctx, -6, -6, 12, 3, shade);
  rect(ctx, -6, -4 - lift, 5, 4 + lift, outline);
  rect(ctx, 1, -4 + lift, 5, 4 - lift, outline);
  rect(ctx, -5, -3 - lift, 3, 2, boot);
  rect(ctx, 2, -3 + lift, 3, 2, boot);
}

function astronaut(ctx, palette, pose, facing, lit) {
  rect(ctx, facing > 0 ? -9 : 4, -13, 5, 9, palette.ink);
  rect(ctx, facing > 0 ? -8 : 5, -12, 3, 6, "#e99a7e");
  body(ctx, palette.ink, lit ? "#ffe6bc" : "#f1e7df", "#91a9ae", "#6e8a9b", pose);
  polygon(ctx, [[-8, -20], [-6, -24], [6, -24], [8, -21], [8, -14], [5, -11], [-6, -11], [-8, -14]], palette.ink);
  polygon(ctx, [[-7, -20], [-5, -23], [5, -23], [7, -20], [7, -15], [5, -12], [-5, -12], [-7, -15]], "#eee6d6");
  rect(ctx, -5, -21, 9, 2, "#fff4db");
  rect(ctx, -5 + facing, -19, 10, 5, "#244761");
  rect(ctx, -4 + facing, -18, 8, 2, "#63afa9");
  rect(ctx, 1 + facing, -18, 2, 1, "#c3ece3");
  rect(ctx, -3, -9, 3, 2, "#bb6b80");
}

function gardener(ctx, palette, pose, facing) {
  body(ctx, palette.ink, "#759a69", "#436751", "#b87255", pose);
  rect(ctx, facing > 0 ? -8 : 4, -9, 4, 5, "#b87255");
  rect(ctx, facing > 0 ? -8 : 4, -9, 4, 1, "#f6d18a");
  rect(ctx, -5, -19, 10, 8, palette.ink);
  rect(ctx, -4, -18, 8, 6, "#f0be8f");
  rect(ctx, -4 + facing, -16, 1, 2, "#503d39");
  rect(ctx, 1 + facing, -16, 1, 2, "#503d39");
  rect(ctx, -8, -22, 16, 3, palette.ink);
  rect(ctx, -5, -26, 10, 5, "#875f49");
  rect(ctx, -4, -25, 8, 3, "#f6d18a");
  rect(ctx, -7, -22, 14, 2, "#ffe4a3");
  rect(ctx, -3, -23, 7, 1, "#dc917b");
  rect(ctx, -4, -10, 7, 1, "#d8e895");
  rect(ctx, 0, -8, 4, 2, "#b2bd7e");
}

function mechanic(ctx, palette, pose, facing, lit) {
  body(ctx, palette.ink, lit ? "#f8cc84" : "#d89f63", "#aa6954", "#62968f", pose);
  rect(ctx, -8, -11, 3, 6, "#ad6e57");
  rect(ctx, 5, -11, 3, 5, "#f1c489");
  rect(ctx, -5, -21, 10, 9, palette.ink);
  rect(ctx, -4, -20, 8, 7, "#eeb58c");
  rect(ctx, -6, -23, 11, 4, "#b65f5a");
  rect(ctx, -5, -24, 8, 2, "#de8274");
  rect(ctx, facing > 0 ? -2 : -8, -21, 10, 2, "#f7a786");
  rect(ctx, -4 + facing, -18, 8, 3, "#313b51");
  rect(ctx, -3 + facing, -18, 2, 1, "#ffd28a");
  rect(ctx, 1 + facing, -18, 2, 1, "#9bc3aa");
  rect(ctx, 1, -9, 3, 3, "#4d6271");
}

export function drawAvatar(ctx, x, y, theme, palette, pose, facing, lit, image) {
  const bob = Math.abs(pose) === 2 ? 1 : 0;
  if (image) {
    ctx.save();
    ctx.translate(x, y - bob);
    ctx.scale(facing, 1);
    ctx.drawImage(image, -Math.floor(image.width / 2), -image.height);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(x, y - bob);
  if (theme === "garden") gardener(ctx, palette, pose, facing);
  else if (theme === "workshop") mechanic(ctx, palette, pose, facing, lit);
  else astronaut(ctx, palette, pose, facing, lit);
  ctx.restore();
}

function block(ctx, x, y, a, b, rise, palette) {
  const [top, right, bottom, left] = diamond(x, y - rise, a, b);
  const lower = ([px, py]) => [px, py + rise];
  polygon(ctx, [left, bottom, lower(bottom), lower(left)], palette.side[0]);
  polygon(ctx, [bottom, right, lower(right), lower(bottom)], palette.side[1]);
  polygon(ctx, [top, right, bottom, left], palette.tile[2]);
  stroke(ctx, [left, top, right], palette.edge);
  stroke(ctx, [lower(left), lower(bottom), lower(right)], palette.ink);
}

function terminal(ctx, x, y, palette) {
  rect(ctx, x - 9, y - 23, 18, 13, palette.ink);
  rect(ctx, x - 8, y - 22, 16, 10, palette.edge);
  rect(ctx, x - 7, y - 21, 14, 8, "#203848");
  rect(ctx, x - 6, y - 20, 11, 1, "#475f70");
  stroke(ctx, [[x - 5, y - 16], [x - 3, y - 16], [x - 1, y - 19], [x + 1, y - 15], [x + 3, y - 17], [x + 5, y - 17]], palette.accent);
  rect(ctx, x + 3, y - 12, 3, 1, palette.light);
}

function bench(ctx, x, y, palette, station) {
  block(ctx, x, y, 12, 5, 8, palette);
  if (station.kind === "console" && /[147]$/.test(station.id)) {
    rect(ctx, x - 10, y - 16, 19, 8, palette.ink);
    rect(ctx, x - 9, y - 15, 17, 4, "#b65f5a");
    rect(ctx, x - 5, y - 17, 8, 2, "#a58379");
    rect(ctx, x - 2, y - 12, 4, 2, palette.light);
  } else if (station.kind === "console" && /[258]$/.test(station.id)) {
    rect(ctx, x - 9, y - 18, 18, 11, palette.ink);
    rect(ctx, x - 8, y - 17, 16, 8, "#5b7c7b");
    rect(ctx, x - 6, y - 15, 7, 3, "#203848");
    rect(ctx, x - 5, y - 14, 5, 1, palette.accent);
    rect(ctx, x + 4, y - 16, 2, 4, palette.light);
    stroke(ctx, [[x + 4, y - 17], [x + 7, y - 24]], palette.edge);
  } else terminal(ctx, x, y, palette);
}

function lamp(ctx, x, y, palette, lit) {
  block(ctx, x, y, 7, 3, 4, palette);
  rect(ctx, x - 2, y - 24, 4, 21, palette.ink);
  rect(ctx, x - 1, y - 23, 2, 19, palette.edge);
  polygon(ctx, [[x - 8, y - 22], [x - 5, y - 29], [x + 5, y - 29], [x + 8, y - 22]], palette.ink);
  polygon(ctx, [[x - 7, y - 23], [x - 4, y - 28], [x + 4, y - 28], [x + 7, y - 23]], lit ? "#f4bc72" : "#ab806a");
  rect(ctx, x - 6, y - 23, 12, 2, lit ? "#fff1bb" : "#6b5559");
  if (lit) rect(ctx, x - 3, y - 22, 6, 1, "#fff8da");
}

function rack(ctx, x, y, palette, count) {
  block(ctx, x, y, 13, 5, 8, palette);
  rect(ctx, x - 11, y - 22, 22, 14, palette.ink);
  rect(ctx, x - 10, y - 21, 20, 2, palette.edge);
  rect(ctx, x - 10, y - 9, 20, 1, palette.edge);
  for (let i = 0; i < 3; i++) {
    const left = x - 8 + i * 6;
    rect(ctx, left, y - 18, 4, 9, "#324864");
    if (i >= count) continue;
    rect(ctx, left, y - 18, 4, 9, "#d99c59");
    rect(ctx, left + 1, y - 20, 2, 2, "#f1e7df");
    rect(ctx, left + 1, y - 17, 1, 6, "#ffd089");
  }
}

function wateringCan(ctx, x, y, palette) {
  block(ctx, x, y, 12, 5, 8, palette);
  stroke(ctx, [[x - 6, y - 19], [x - 11, y - 18], [x - 11, y - 14], [x - 6, y - 13]], "#f6d18a");
  polygon(ctx, [[x + 2, y - 15], [x + 12, y - 23], [x + 14, y - 20], [x + 6, y - 12]], "#cf8d59");
  rect(ctx, x + 10, y - 23, 5, 2, "#f6d18a");
  rect(ctx, x - 7, y - 20, 13, 10, palette.ink);
  rect(ctx, x - 6, y - 19, 11, 8, "#ddaa67");
  rect(ctx, x - 5, y - 18, 3, 6, "#f6d18a");
  rect(ctx, x - 3, y - 20, 6, 2, "#b87255");
}

function plant(ctx, x, y, palette, states) {
  polygon(ctx, [[x - 8, y - 12], [x + 8, y - 12], [x + 5, y - 2], [x, y], [x - 5, y - 2]], palette.ink);
  polygon(ctx, [[x - 7, y - 10], [x + 7, y - 10], [x + 4, y - 2], [x, y - 1], [x - 4, y - 2]], "#b87255");
  rect(ctx, x - 5, y - 9, 2, 5, "#dc917b");
  rect(ctx, x - 8, y - 13, 16, 3, "#d59e69");
  rect(ctx, x - 6, y - 13, 12, 2, states.wet ? "#2d3431" : "#875f49");
  if (states.wet) rect(ctx, x - 4, y - 13, 4, 1, "#89b4a4");
  stroke(ctx, [[x, y - 12], [x - 1, y - 23], [x + 2, y - 27]], "#aec379");
  polygon(ctx, [[x - 1, y - 19], [x - 6, y - 19], [x - 11, y - 25], [x - 5, y - 25]], "#849a69");
  polygon(ctx, [[x, y - 21], [x + 3, y - 27], [x + 10, y - 27], [x + 7, y - 23]], "#aec379");
  if (states.bloom) {
    rect(ctx, x, y - 31, 5, 7, "#f6a58a");
    rect(ctx, x - 2, y - 29, 9, 3, "#f6a58a");
    rect(ctx, x + 1, y - 29, 3, 3, "#fff1b9");
  }
}

const digits = ["111101101101111", "010110010010111", "111001111100111", "111001111001111"];
function statusBadge(ctx, x, y, states, palette) {
  rect(ctx, x + 6, y - 29, 9, 8, palette.ink);
  if (states.installed) {
    stroke(ctx, [[x + 8, y - 25], [x + 10, y - 23], [x + 13, y - 27]], palette.accent);
    return;
  }
  const pattern = digits[states.count];
  if (pattern) {
    for (let i = 0; i < pattern.length; i++) {
      if (pattern[i] === "1") rect(ctx, x + 9 + i % 3, y - 28 + Math.floor(i / 3), 1, 1, palette.light);
    }
  } else rect(ctx, x + 9, y - 25, 3, 1, palette.light);
}

export function drawStation(ctx, station, x, y, image, states, palette) {
  if (image) ctx.drawImage(image, x - Math.floor(image.width / 2), y - image.height);
  else if (station.kind === "lamp") lamp(ctx, x, y, palette, states.light);
  else if (station.kind === "plant") plant(ctx, x, y, palette, states);
  else if (station.kind === "rack") rack(ctx, x, y, palette, states.count ?? 1);
  else if (station.kind === "can") wateringCan(ctx, x, y, palette);
  else bench(ctx, x, y, palette, station);
  if (states.count !== undefined || states.installed) statusBadge(ctx, x, y, states, palette);
}

export function drawBarrier(ctx, x, y, palette, theme) {
  block(ctx, x, y, 11, 5, 9, palette);
  polygon(ctx, diamond(x, y - 9, 8, 3), palette.side[1]);
  if (theme === "garden") {
    for (const [dx, dy] of [[-5, 1], [0, -1], [4, 1]]) {
      polygon(ctx, [[x + dx - 4, y + dy - 10], [x + dx - 1, y + dy - 16],
        [x + dx + 2, y + dy - 15], [x + dx + 4, y + dy - 10]], "#759063");
      rect(ctx, x + dx, y + dy - 15, 2, 2, dx ? "#dfb77c" : "#e69b84");
    }
    return;
  }
  if (theme === "workshop") {
    rect(ctx, x - 4, y - 8, 6, 2, "#d6a373");
    rect(ctx, x - 4, y - 7, 1, 3, "#a6675c");
    rect(ctx, x + 1, y - 7, 1, 3, "#a6675c");
  }
  stroke(ctx, [[x - 5, y - 9], [x, y - 7], [x + 4, y - 9]], palette.edge);
  rect(ctx, x - 5, y - 4, 2, 1, palette.light);
  rect(ctx, x - 2, y - 3, 2, 1, palette.light);
}
