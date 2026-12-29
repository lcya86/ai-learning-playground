import { halfTile, height, positionAt, project, unproject, width } from "/project.js";

const themes = {
  space: { sky: "#09132b", horizon: "#263454", tile: ["#35496a", "#314365"], line: "#435a7b", side: "#1d2c4a", accent: "#a8f7d6", station: "#77b4d3" },
  garden: { sky: "#172f2b", horizon: "#587554", tile: ["#536f56", "#4d674f"], line: "#648264", side: "#2c483d", accent: "#f4df91", station: "#e8b883" },
  workshop: { sky: "#142342", horizon: "#3b5366", tile: ["#4b6580", "#435a72"], line: "#56768b", side: "#2a4059", accent: "#a6efdf", station: "#85c9c5" },
};
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const distance = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
const directions = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };

function polygon(ctx, points, fill, stroke) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}

function pill(ctx, x, y, w, h, fill, radius = 8) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(radius, w / 2, h / 2));
  ctx.fillStyle = fill;
  ctx.fill();
}

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function diamond(x, y, a, b) { return [[x, y - b], [x + a, y], [x, y + b], [x - a, y]]; }

function block(ctx, x, y, a, b, rise, colors) {
  const [top, right, bottom, left] = diamond(x, y - rise, a, b);
  polygon(ctx, [left, bottom, [bottom[0], bottom[1] + rise], [left[0], left[1] + rise]], colors[1]);
  polygon(ctx, [bottom, right, [right[0], right[1] + rise], [bottom[0], bottom[1] + rise]], colors[2]);
  polygon(ctx, [top, right, bottom, left], colors[0]);
}

function backdrop(ctx, theme, palette, image) {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, palette.sky);
  sky.addColorStop(1, palette.horizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  if (image) {
    const scale = Math.max(width / image.width, height / image.height);
    ctx.drawImage(image, (width - image.width * scale) / 2, (height - image.height * scale) / 2, image.width * scale, image.height * scale);
    ctx.fillStyle = "#06101b40";
    ctx.fillRect(0, 0, width, height);
    return;
  }
  if (theme === "space") {
    for (let i = 0; i < 104; i++) ellipse(ctx, (i * 137.63 + 30) % width, (i * 83.13 + 13) % height,
      i % 13 === 0 ? 2 : 0.8, i % 13 === 0 ? 2 : 0.8, i % 5 === 0 ? "#c8fbe6a0" : "#b6ccff65");
    const planet = ctx.createLinearGradient(736, 25, 856, 152);
    planet.addColorStop(0, "#c28c93");
    planet.addColorStop(1, "#47385f");
    ellipse(ctx, 782, 97, 65, 65, planet);
    ctx.save();
    ctx.translate(782, 100); ctx.rotate(-0.32);
    ctx.beginPath(); ctx.ellipse(0, 0, 101, 22, 0, 0, Math.PI * 2); ctx.strokeStyle = "#f2b8ae77"; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
  } else if (theme === "garden") {
    const light = ctx.createRadialGradient(701, 24, 2, 701, 24, 380);
    light.addColorStop(0, "#ffe5a977"); light.addColorStop(1, "#ffe5a900");
    ctx.fillStyle = light; ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 9; i++) {
      const x = i * 125 - 40;
      polygon(ctx, [[x, 269], [x + 9, 160], [x + 39, 111], [x + 67, 198], [x + 97, 269]], "#18383385");
      polygon(ctx, [[x, 0], [x + 5, 0], [x + 110, 275], [x + 105, 275]], "#b5c99825");
    }
    for (let i = 0; i < 21; i++) ellipse(ctx, (i * 89) % width, 18 + (i * 51) % 250, 2, 2, "#fff1aa78");
  } else {
    for (let i = 0; i < 11; i++) polygon(ctx, [[i * 103, 22], [i * 103 + 22, 22], [i * 103 - 22, 222], [i * 103 - 42, 222]], "#a8cbc21c");
  }
}

function actor(ctx, x, y, color, walking, time) {
  const bob = walking ? Math.sin(time / 68) * 2.6 : 0;
  ellipse(ctx, x, y + 2, 19, 8, "#0b17256d");
  pill(ctx, x - 14, y - 16 + bob, 10, 15, "#182940");
  pill(ctx, x + 4, y - 16 - bob, 10, 15, "#182940");
  pill(ctx, x - 16, y - 37 + bob, 32, 26, color, 10);
  pill(ctx, x - 19, y - 60 + bob, 38, 29, "#f1f1dc", 12);
  pill(ctx, x - 13, y - 55 + bob, 27, 17, "#1a3245", 6);
  ellipse(ctx, x - 4, y - 46 + bob, 2.6, 3.2, color);
  ellipse(ctx, x + 6, y - 46 + bob, 2.6, 3.2, color);
  pill(ctx, x - 6, y - 28 + bob, 12, 5, "#162d42");
}

function stationArt(ctx, station, x, y, image, states, palette) {
  const count = states.count;
  ellipse(ctx, x, y + 3, 29, 10, "#09122177");
  if (states.light || states.bloom) {
    const halo = ctx.createRadialGradient(x, y - 45, 0, x, y - 45, 82);
    halo.addColorStop(0, states.light ? "#ffe39a80" : "#bcf8a65a");
    halo.addColorStop(1, "#ffe39a00");
    ctx.fillStyle = halo; ctx.fillRect(x - 82, y - 127, 164, 164);
  }
  if (image) {
    const scale = Math.min(78 / image.width, 88 / image.height);
    ctx.drawImage(image, x - image.width * scale / 2, y - image.height * scale, image.width * scale, image.height * scale);
  } else if (station.kind === "lamp") {
    block(ctx, x, y, 22, 10, 7, ["#9fb6bf", "#435b71", "#334a61"]);
    pill(ctx, x - 4, y - 68, 8, 62, "#b6c5bd");
    polygon(ctx, [[x - 18, y - 65], [x - 11, y - 86], [x + 11, y - 86], [x + 18, y - 65]], "#e1b87c");
    ellipse(ctx, x, y - 65, 18, 6, states.light ? "#fff4ae" : "#ac906f");
  } else if (station.kind === "plant") {
    polygon(ctx, [[x - 24, y - 29], [x + 24, y - 29], [x + 17, y - 7], [x, y], [x - 17, y - 7]], "#b16e51");
    ellipse(ctx, x, y - 29, 24, 9, "#d19b73");
    ellipse(ctx, x, y - 29, 18, 6, states.wet ? "#362d2d" : "#6d4936");
    pill(ctx, x - 2, y - 67, 4, 39, "#9dc976");
    polygon(ctx, [[x, y - 49], [x - 28, y - 55], [x - 29, y - 69], [x - 9, y - 64]], "#a9d58f");
    polygon(ctx, [[x, y - 59], [x + 9, y - 78], [x + 28, y - 80], [x + 23, y - 66]], "#75ab67");
    if (states.bloom) {
      for (let i = 0; i < 5; i++) ellipse(ctx, x + Math.sin(i * 1.26) * 10, y - 81 + Math.cos(i * 1.26) * 9, 7, 6, "#f9c69c");
      ellipse(ctx, x, y - 81, 6, 6, "#fff0a4");
    }
  } else {
    block(ctx, x, y, 30, 16, 27, [palette.station, "#48647a", "#29465b"]);
    if (station.kind === "rack") {
      pill(ctx, x - 26, y - 65, 52, 30, "#213a54", 5);
      for (let i = 0; i < (count ?? 1); i++) {
        pill(ctx, x - 13 + i * 12, y - 62, 11, 22, "#edcb76", 4);
        pill(ctx, x - 10 + i * 12, y - 66, 5, 5, "#fcdda1", 2);
      }
    } else if (station.kind === "can") {
      pill(ctx, x - 19, y - 60, 37, 27, "#e8b273", 11);
      polygon(ctx, [[x + 12, y - 45], [x + 29, y - 60], [x + 32, y - 56], [x + 20, y - 40]], "#e8b273");
      ellipse(ctx, x + 31, y - 58, 6, 4, "#f6dba2");
    } else {
      pill(ctx, x - 22, y - 70, 44, 34, "#a1c4c0", 7);
      pill(ctx, x - 18, y - 66, 36, 24, "#203a50", 4);
      ctx.strokeStyle = palette.accent; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(x - 13, y - 53); ctx.lineTo(x - 6, y - 53); ctx.lineTo(x - 2, y - 59); ctx.lineTo(x + 4, y - 49);
      ctx.lineTo(x + 7, y - 53); ctx.lineTo(x + 13, y - 53); ctx.stroke();
    }
  }
  if (count !== undefined || states.installed) {
    const state = states.installed ? "已装" : `× ${count}`;
    pill(ctx, x + 17, y - 69, 32, 20, "#102c3b");
    ctx.font = "bold 12px sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = palette.accent; ctx.fillText(state, x + 33, y - 55);
  }
}

function trimProp(image) {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const { width: w, height: h } = canvas;
  const pixels = ctx.getImageData(0, 0, w, h).data;
  let left = w, top = h, right = -1, bottom = -1, transparent = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const alpha = pixels[(y * w + x) * 4 + 3];
      if (alpha < 16) { transparent++; continue; }
      left = Math.min(x, left); top = Math.min(y, top); right = Math.max(x, right); bottom = Math.max(y, bottom);
    }
  }
  if (right < left || transparent < w * h * 0.025) return undefined;
  const crop = document.createElement("canvas");
  crop.width = right - left + 1; crop.height = bottom - top + 1;
  crop.getContext("2d").drawImage(image, left, top, crop.width, crop.height, 0, 0, crop.width, crop.height);
  return crop;
}

function make(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content) node.textContent = content;
  return node;
}

function control(text, click, className = "") {
  const button = make("button", className, text);
  button.type = "button";
  button.addEventListener("click", click);
  return button;
}

// The floor and the interaction targets share the same server-authored grid.
export function mountScene(host, callbacks) {
  const section = make("section", "world-scene");
  const header = make("div", "scene-heading");
  const heading = make("h2", "scene-name");
  const artLabel = make("span", "scene-art-label");
  header.append(heading, artLabel);
  const canvas = make("canvas", "scene-canvas");
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", "场景地图。用方向键移动，靠近道具后按回车操作。");
  const status = make("p", "scene-status");
  status.setAttribute("role", "status");
  const footer = make("div", "scene-footer");
  const stations = make("div", "scene-stations");
  const actions = make("div", "scene-actions");
  footer.append(stations, actions);
  section.append(header, canvas, status, footer);
  host.replaceChildren(section);
  const ctx = canvas.getContext("2d");
  const art = new Map();
  const buttons = new Map();
  let view, facts, playing = false, pending = false, disposed = false, localMessage = "";
  let motion, receivedAt = 0, selected, queued, held, frame = 0, version, artFailures = 0;
  let targets = [], deviceScale = 1, actionKey = "", loading = false, loadTimer;
  const walking = () => !!motion && motion.remainingMs > performance.now() - receivedAt;
  const blocked = (cell) => !cell.every((value, axis) => value >= 0 && value < view.size[axis]) ||
    view.walls.some(wall => same(wall, cell)) || view.stations.some(station => same(station.at, cell));
  const available = (station) => !loading && !walking() && !pending && station.use.some(cell => same(cell, motion.path.at(-1) ?? motion.cell));
  const currentStation = () => view.stations.find(station => station.id === selected && available(station)) ?? view.stations.find(available);

  function schedule() { if (!frame && !disposed) frame = requestAnimationFrame(draw); }

  function syncControls() {
    const near = playing && currentStation();
    const travelling = walking();
    const hint = loading ? "正在载入场景…" : !playing ? "这一题的最终场景" : localMessage || (travelling || pending ? "正在前往操作点…" :
      near ? `已靠近${near.label}，可以操作。` : "点地面或用方向键移动。走到道具旁，再执行动作。");
    if (status.textContent !== hint) status.textContent = hint;
    for (const [id, { element, station }] of buttons) {
      const nearby = playing && available(station);
      element.textContent = `${nearby ? "互动" : "前往"} ${station.label}`;
      element.disabled = !playing || loading;
      element.classList.toggle("nearby", !!nearby);
      element.setAttribute("aria-pressed", String(id === selected));
    }
    const options = near ? view.actionBindings.filter(binding => binding.stationId === near.id) : [];
    const key = `${near?.id ?? ""}/${options.map(binding => binding.actionIndex)}`;
    if (key !== actionKey) {
      actionKey = key;
      actions.replaceChildren(...options.map(({ actionIndex }) => {
        const action = facts.actions[actionIndex];
        const button = control(action.label, () => execute(actionIndex), "scene-action");
        const effect = [...action.effects, ...action.observes.map(label => `可观察：${label}`)].join(" · ");
        if (effect) {
          const description = make("small", "scene-effect", effect);
          description.id = `scene-effect-${actionIndex}`;
          button.setAttribute("aria-label", action.label);
          button.setAttribute("aria-describedby", description.id);
          button.append(description);
        }
        return button;
      }));
    }
    artLabel.textContent = !version || loading ? "" : art.size > 0
      ? artFailures ? "部分素材使用基础画面" : "专属场景" : "基础场景";
  }

  function acceptMotion(next) {
    if (!motion || next.seq > motion.seq || (next.seq === motion.seq && next.remainingMs < Math.max(0, motion.remainingMs - (performance.now() - receivedAt)))) {
      motion = next;
      receivedAt = performance.now();
    }
    schedule();
  }

  function shortestUse(station, from) {
    const seen = new Set([String(from)]);
    const queue = [{ cell: from, length: 0 }];
    const uses = [];
    for (let index = 0; index < queue.length; index++) {
      const { cell, length } = queue[index];
      if (uses.length && length > uses[0].length) break;
      if (station.use.some(use => same(use, cell))) uses.push({ cell, length });
      for (const [dx, dy] of Object.values(directions).slice(0, 4)) {
        const next = [cell[0] + dx, cell[1] + dy];
        if (blocked(next) || seen.has(String(next))) continue;
        seen.add(String(next));
        queue.push({ cell: next, length: length + 1 });
      }
    }
    return uses.sort((a, b) => a.cell[1] - b.cell[1] || a.cell[0] - b.cell[0])[0]?.cell;
  }

  async function walk(to) {
    if (!playing || loading || callbacks.busy() || blocked(to)) return;
    if (pending || walking()) { queued = to; return; }
    if (same(to, motion.path.at(-1) ?? motion.cell)) return;
    pending = true;
    localMessage = "";
    schedule();
    try {
      const next = await callbacks.walk(view.sceneId, motion.seq + 1, to);
      if (!disposed && playing && next.sceneId === view.sceneId) acceptMotion(next);
    } catch (error) {
      if (!disposed && playing) {
        localMessage = error.message === "UNREACHABLE" ? "这里走不过去。试试旁边的地砖。" : "位置已刷新，请再选一次。";
        queued = undefined;
        await callbacks.resync();
      }
    } finally { pending = false; schedule(); }
  }

  function execute(actionIndex) {
    const station = view.stations.find(item => item.id === view.actionBindings.find(binding => binding.actionIndex === actionIndex)?.stationId);
    if (playing && station && available(station) && !callbacks.busy()) {
      held = queued = undefined;
      localMessage = "";
      callbacks.act(actionIndex, view.sceneId, motion.seq);
    }
  }

  function choose(station) {
    if (!playing || loading || callbacks.busy()) return;
    selected = station.id;
    localMessage = "";
    if (available(station)) {
      const options = view.actionBindings.filter(binding => binding.stationId === station.id);
      if (options.length === 1) execute(options[0].actionIndex);
      else {
        schedule();
        requestAnimationFrame(() => { if (!disposed) actions.querySelector("button")?.focus(); });
      }
    } else {
      const target = shortestUse(station, motion.path.at(-1) ?? motion.cell);
      if (target) void walk(target);
    }
    schedule();
  }

  function advanceHeld() {
    const [dx, dy] = held;
    const [x, y] = motion.path.at(-1) ?? motion.cell;
    void walk([x + dx, y + dy]);
  }

  function onKey(event) {
    if (!playing || loading) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (!event.repeat && currentStation()) choose(currentStation());
      return;
    }
    const vector = directions[event.key] ?? directions[event.key.toLowerCase()];
    if (!vector || !Array.isArray(vector)) return;
    event.preventDefault();
    if (event.repeat) return;
    held = vector;
    selected = undefined;
    queued = undefined;
    if (!walking() && !pending) advanceHeld();
  }

  function onClick(event) {
    if (!playing || loading) return;
    const rect = canvas.getBoundingClientRect();
    const point = [(event.clientX - rect.left) * width / rect.width, (event.clientY - rect.top) * height / rect.height];
    for (const target of targets.slice().reverse()) {
      const [x, y] = project(target.cell);
      const [mx, my] = point;
      if (Math.abs(mx - x) > target.halfWidth || my > y + 4 || my < y - target.rise) continue;
      if (target.station) choose(target.station);
      return;
    }
    selected = undefined;
    localMessage = "";
    void walk(unproject(point));
    schedule();
  }

  function renderScene(time) {
    const palette = themes[view.theme] || themes.workshop;
    ctx.setTransform(deviceScale, 0, 0, deviceScale, 0, 0);
    backdrop(ctx, view.theme, palette, art.get("background"));
    const [sx, sy] = view.size;
    const [a, b] = halfTile;
    for (let y = 0; y < sy; y++) {
      for (let x = 0; x < sx; x++) {
        const point = project([x, y]);
        if (x === sx - 1 || y === sy - 1) block(ctx, point[0], point[1] + 13, a, b, 13, [palette.side, palette.side, "#10243a"]);
      }
    }
    const active = view.stations.find(station => station.id === selected);
    for (let y = 0; y < sy; y++) for (let x = 0; x < sx; x++) {
      const [px, py] = project([x, y]);
      polygon(ctx, diamond(px, py, a, b), palette.tile[(x + y) % 2], palette.line);
      if (active?.use.some(cell => same(cell, [x, y]))) polygon(ctx, diamond(px, py, a - 6, b - 4), `${palette.accent}40`, palette.accent);
    }
    if (walking()) {
      for (const cell of motion.path) {
        const [x, y] = project(cell);
        ellipse(ctx, x, y, 4, 2.2, `${palette.accent}9e`);
      }
    }
    const entities = [
      ...view.walls.map((cell, i) => ({ id: `wall-${i}`, cell, halfWidth: 30, rise: 42 })),
      ...view.stations.map(station => ({ id: station.id, cell: station.at, station, halfWidth: 35, rise: 90 })),
      { id: "avatar", cell: positionAt(motion, receivedAt, time) },
    ].sort((left, right) => project(left.cell)[1] - project(right.cell)[1] || left.id.localeCompare(right.id));
    targets = [];
    for (const entity of entities) {
      const [x, y] = project(entity.cell);
      if (entity.id === "avatar") { actor(ctx, x, y, palette.accent, walking(), time); continue; }
      if (!entity.station) {
        block(ctx, x, y, 30, 15, 31, [palette.line, palette.side, "#1e3542"]);
        polygon(ctx, diamond(x, y - 32, 12, 6), `${palette.accent}75`);
      } else {
        const station = entity.station;
        const states = Object.fromEntries(view.visualBindings.filter(binding => binding.stationId === station.id)
          .map(binding => [binding.display, facts.facts[binding.factIndex]?.value]).filter(([, value]) => value != null));
        stationArt(ctx, station, x, y, art.get(station.assetId), states, palette);
        if (selected === station.id) {
          ctx.strokeStyle = palette.accent; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(x, y + 3, 34, 13, 0, 0, Math.PI * 2); ctx.stroke();
        }
      }
      targets.push(entity);
    }
  }

  function draw(time) {
    frame = 0;
    if (!view || disposed) return;
    if (playing && !loading && !walking() && !pending && !callbacks.busy()) {
      if (queued) { const target = queued; queued = undefined; void walk(target); }
      else if (held) advanceHeld();
    }
    if (!loading) renderScene(time);
    syncControls();
    if (walking() || pending) schedule();
  }

  function resize() {
    const scale = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width === width * scale && canvas.height === height * scale) return;
    deviceScale = scale;
    canvas.width = width * scale; canvas.height = height * scale;
    schedule();
  }

  function onVisibility() {
    if (document.hidden) held = queued = undefined;
    else if (playing && !callbacks.busy()) void callbacks.resync();
  }

  canvas.addEventListener("keydown", onKey);
  canvas.addEventListener("keyup", event => { if (directions[event.key] || directions[event.key.toLowerCase()]) held = undefined; });
  canvas.addEventListener("blur", () => { held = undefined; });
  canvas.addEventListener("click", onClick);
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", onVisibility);
  resize();

  return {
    update(next, activity, enabled, assetBase) {
      view = next; facts = activity.view; playing = enabled;
      section.dataset.theme = view.theme;
      heading.textContent = view.place;
      footer.hidden = !enabled;
      if (!enabled) { queued = held = selected = undefined; }
      if (!enabled) { motion = next.motion; receivedAt = performance.now(); }
      else acceptMotion(next.motion);
      if (!buttons.size) for (const station of view.stations) {
        const element = control(station.label, () => choose(station), "scene-station");
        buttons.set(station.id, { element, station });
        stations.append(element);
      }
      if (next.art.phase === "locked" && next.art.manifestVersion !== version) {
        const lock = next.art.manifestVersion;
        version = lock;
        art.clear();
        artFailures = next.art.assets.filter(asset => asset.state === "fallback").length;
        const generated = next.art.assets.filter(asset => asset.state === "generated");
        loading = generated.length > 0;
        if (loading) {
          const finish = () => {
            if (disposed || lock !== version || !loading) return;
            clearTimeout(loadTimer);
            artFailures += generated.length - art.size;
            loading = false;
            schedule();
          };
          loadTimer = setTimeout(finish, 5000);
          const requests = generated.map(async asset => {
            const image = new Image();
            image.src = `${assetBase}/${asset.assetId}?v=${lock}`;
            await image.decode();
            if (disposed || lock !== version || !loading) return;
            const cropped = asset.assetId === "background" ? image : trimProp(image);
            if (cropped) art.set(asset.assetId, cropped);
          });
          void Promise.allSettled(requests).then(finish);
        }
      }
      schedule();
    },
    destroy() {
      disposed = true;
      cancelAnimationFrame(frame);
      clearTimeout(loadTimer);
      art.clear();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      section.remove();
    },
  };
}
