import { halfTile, height, project, width } from "/project.js";

export function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

// Rasterize by pixel centers so sloped edges never acquire partially covered pixels.
export function polygon(ctx, points, color) {
  const lo = Math.min(...points.map(point => point[1]));
  const hi = Math.max(...points.map(point => point[1]));
  ctx.fillStyle = color;
  for (let y = lo; y < hi; y++) {
    const crossings = [];
    const row = y + 0.5;
    for (let i = 0; i < points.length; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[(i + 1) % points.length];
      if ((y1 > row) === (y2 > row)) continue;
      crossings.push(x1 + (x2 - x1) * (row - y1) / (y2 - y1));
    }
    crossings.sort((a, b) => a - b);
    for (let i = 0; i < crossings.length; i += 2) {
      const left = Math.ceil(crossings[i] - 0.5);
      const right = Math.ceil(crossings[i + 1] - 0.5);
      ctx.fillRect(left, y, right - left, 1);
    }
  }
}

export function stroke(ctx, points, color) {
  ctx.fillStyle = color;
  for (let i = 1; i < points.length; i++) {
    let [x, y] = points[i - 1].map(Math.round);
    const [endX, endY] = points[i].map(Math.round);
    const dx = Math.abs(endX - x);
    const dy = -Math.abs(endY - y);
    const sx = x < endX ? 1 : -1;
    const sy = y < endY ? 1 : -1;
    let err = dx + dy;
    while (true) {
      ctx.fillRect(x, y, 1, 1);
      if (x === endX && y === endY) break;
      const twice = err * 2;
      if (twice >= dy) { err += dy; x += sx; }
      if (twice <= dx) { err += dx; y += sy; }
    }
  }
}

export function diamond(x, y, a, b) { return [[x, y - b], [x + a, y], [x, y + b], [x - a, y]]; }

function disk(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  for (let dy = -ry; dy < ry; dy++) {
    const half = Math.floor(rx * Math.sqrt(1 - ((dy + 0.5) / ry) ** 2));
    ctx.fillRect(x - half, y + dy, half * 2, 1);
  }
}

function ridge(ctx, y, offsets, color) {
  const peaks = offsets.map((offset, i) => [Math.round(i * width / (offsets.length - 1)), y + offset]);
  polygon(ctx, [...peaks, [width, height], [0, height]], color);
}

function space(ctx, palette) {
  for (let i = 0; i < 110; i++) {
    const x = (i * 103 + 14) % 318;
    const y = (i * 61 + 7) % 128;
    rect(ctx, x, y, 1, 1, i % 9 ? palette.sky[3] : palette.paper);
    if (i % 23 === 0) {
      rect(ctx, x - 2, y, 5, 1, "#7a92ad");
      rect(ctx, x, y - 2, 1, 5, "#7a92ad");
      rect(ctx, x, y, 1, 1, palette.paper);
    }
  }
  const ring = [[197, 58], [198, 52], [209, 44], [230, 37], [267, 32], [286, 33], [293, 37],
    [292, 42], [280, 50], [258, 57], [221, 62], [205, 62], [197, 58]];
  stroke(ctx, ring, "#805979");
  disk(ctx, 246, 44, 27, 25, "#5d436d");
  disk(ctx, 242, 41, 24, 22, "#bb6b80");
  disk(ctx, 237, 35, 17, 15, "#e99a7e");
  disk(ctx, 233, 30, 11, 7, "#ffca90");
  stroke(ctx, [[220, 45], [227, 47], [236, 47], [243, 45], [251, 45], [260, 42], [268, 42]], "#805979");
  stroke(ctx, [[225, 53], [235, 55], [244, 54], [256, 50], [267, 50]], "#e99a7e");
  stroke(ctx, ring.slice(7), "#f6bd9e");
  stroke(ctx, ring.slice(7).map(([x, y]) => [x, y + 2]), "#bb6b80");
  ridge(ctx, 137, [5, -4, 3, -14, 8, -2, -10, 6, -6], palette.sky[2]);
  ridge(ctx, 149, [-1, 3, -5, 2, 12, 4, 9, -1, 4], "#181f39");
  for (const [x, y] of [[31, 122], [55, 115], [278, 126], [291, 119]]) {
    rect(ctx, x, y, 2, 24, "#121a32");
    rect(ctx, x - 4, y + 10, 10, 2, "#121a32");
    rect(ctx, x, y - 1, 1, 1, palette.accent);
  }
}

function garden(ctx, palette) {
  rect(ctx, 0, 0, width, 85, "#577b6d");
  rect(ctx, 0, 20, width, 37, "#79987d");
  rect(ctx, 0, 28, width, 15, "#a5ad83");
  disk(ctx, 71, 34, 18, 18, "#f8d797");
  disk(ctx, 68, 30, 13, 13, "#fff1c2");
  for (const [x, y] of [[17, 15], [136, 29], [215, 16], [274, 33]]) {
    rect(ctx, x, y, 22, 2, "#b6bb95");
    rect(ctx, x + 6, y - 2, 26, 2, "#b6bb95");
    rect(ctx, x + 12, y - 4, 10, 2, "#b6bb95");
  }
  ridge(ctx, 75, [-3, -18, -8, 3, -10, -17, -3, -10, 0], "#658a70");
  ridge(ctx, 87, [-7, 2, -11, -1, 3, -9, -13, 1, 12], "#426959");
  ridge(ctx, 105, [5, -13, -5, -10, 5, -4, 11, -3, -10], "#34554c");
  for (let x = 0; x < 385; x += 56) {
    stroke(ctx, [[x - 36, 125], [x - 2, 37], [x + 30, 0]], "#294c46");
    stroke(ctx, [[x - 33, 125], [x + 1, 37], [x + 33, 0]], "#4b7662");
  }
  for (const y of [39, 78, 111]) {
    rect(ctx, 0, y, width, 2, "#294c46");
    rect(ctx, 0, y + 2, width, 1, "#6d9475");
  }
  for (const [x, y] of [[11, 91], [302, 89], [20, 113], [294, 117]]) {
    rect(ctx, x - 2, y + 9, 6, 15, "#343e38");
    disk(ctx, x, y + 5, 11, 12, "#35574e");
    disk(ctx, x - 4, y, 8, 9, "#537b5b");
    rect(ctx, x - 7, y - 2, 5, 2, "#7b9d69");
    rect(ctx, x + 4, y + 5, 2, 2, "#d59870");
  }
  rect(ctx, 0, 144, width, height - 144, palette.sky[0]);
}

function workshop(ctx, palette) {
  rect(ctx, 0, 21, width, 119, "#3b354d");
  for (let x = 12; x < width; x += 52) {
    rect(ctx, x, 31, 43, 85, "#24283f");
    rect(ctx, x + 2, 33, 38, 77, "#4a455c");
    rect(ctx, x + 3, 35, 36, 2, "#6a5e71");
    rect(ctx, x + 7, 62, 25, 16, "#323449");
    for (let y = 65; y < 78; y += 4) rect(ctx, x + 9, y, 21, 1, "#746578");
    rect(ctx, x + 26, 84, 2, 8, "#b18b78");
  }
  for (const y of [19, 97]) {
    rect(ctx, 0, y, width, 4, "#7a5359");
    rect(ctx, 0, y, width, 1, "#b97967");
    for (let x = 12; x < width; x += 52) rect(ctx, x + 15, y - 1, 4, 6, "#574653");
  }
  for (const x of [72, 247]) {
    polygon(ctx, [[x - 15, 24], [x + 15, 24], [x + 38, 96], [x - 38, 96]], "#e6ae6525");
    rect(ctx, x - 18, 23, 36, 5, "#27283d");
    rect(ctx, x - 14, 28, 28, 2, palette.light);
  }
  ridge(ctx, 128, [-3, 8, -2, 2, 0], "#282b42");
}

function ground(ctx, view, palette) {
  const [sx, sy] = view.size;
  const [a, b] = halfTile;
  const corners = [[-0.5, -0.5], [sx - 0.5, -0.5], [sx - 0.5, sy - 0.5], [-0.5, sy - 0.5]].map(project);
  const [, east, south, west] = corners;
  const lower = ([x, y], depth = 10) => [x, y + depth];
  polygon(ctx, [west, south, east, lower(east, 13), lower(south, 14), lower(west, 13)], "#111827b8");
  polygon(ctx, [west, south, lower(south), lower(west)], palette.side[0]);
  polygon(ctx, [south, east, lower(east), lower(south)], palette.side[1]);
  stroke(ctx, [lower(west, 3), lower(south, 3), lower(east, 3)], palette.edge);
  stroke(ctx, [lower(west, 8), lower(south, 8), lower(east, 8)], palette.side[2]);
  for (let y = 0; y < sy; y++) for (let x = 0; x < sx; x++) {
    const [px, py] = project([x, y]);
    const corners = diamond(px, py, a, b);
    const swatch = (x * 11 + y * 7 + x * y) % 7;
    const lit = x + y <= 5;
    polygon(ctx, corners, palette.tile[lit ? swatch < 4 ? 2 : 1 : swatch < 4 ? 1 : 0]);
    stroke(ctx, [corners[3], corners[2], corners[1]], palette.side[0]);
    if (lit || swatch === 0) stroke(ctx, [corners[3], corners[0], corners[1]], `${palette.edge}82`);
    if (view.theme === "garden") {
      const gx = px - 8 + (swatch * 5) % 15;
      const gy = py - 3 + (y + x * 3) % 7;
      rect(ctx, gx, gy, 3, 1, palette.edge);
      rect(ctx, gx + 1, gy + 1, 2, 1, `${palette.edge}85`);
      if (swatch <= 1) rect(ctx, px + 5, py, 2, 1, "#ac965c");
    } else {
      rect(ctx, px - 11, py, 1, 1, palette.edge);
      rect(ctx, px + 10, py, 1, 1, palette.edge);
      if (swatch === 2) stroke(ctx, [[px - 5, py - 1], [px - 2, py + 1], [px + 2, py + 1]], palette.side[0]);
    }
  }
  stroke(ctx, [...corners, corners[0]], palette.edge);
}

export function drawEnvironment(ctx, view, palette, background) {
  rect(ctx, 0, 0, width, height, palette.sky[0]);
  if (background) ctx.drawImage(background, 0, 0);
  else {
    rect(ctx, 0, 39, width, 47, palette.sky[1]);
    rect(ctx, 0, 86, width, 43, palette.sky[2]);
    if (view.theme === "space") space(ctx, palette);
    else if (view.theme === "garden") garden(ctx, palette);
    else workshop(ctx, palette);
  }
  ground(ctx, view, palette);
}
