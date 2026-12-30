import { halfTile, height, positionAt, project, unproject, width } from "/project.js";
import { diamond, drawEnvironment, polygon, rect, stroke } from "/scene-environment.js";
import { themes } from "/scene-palette.js";
import { drawAvatar, drawBarrier, drawObjectLight, drawShadow, drawStation } from "/scene-objects.js";

const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const directions = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
const spriteWidth = 38;
const spriteHeight = 38;
const spriteX = 18;
const spriteY = 34;
const avatarWidth = 28;
const avatarHeight = 32;
const avatarXOffset = 14;
const avatarYOffset = 30;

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
  return [left, top, right - left + 1, bottom - top + 1];
}

function normalizeArtwork(image, kind, palette) {
  const canvas = document.createElement("canvas");
  const background = kind === "background";
  const source = background ? [0, 0, image.width, image.height] : trimProp(image);
  if (!source) return undefined;
  const [, , w, h] = source;
  const scale = background
    ? Math.max(width / w, height / h)
    : Math.min((kind === "avatar" ? 22 : 30) / w, (kind === "avatar" ? 27 : 33) / h);
  const dw = Math.max(1, Math.round(w * scale));
  const dh = Math.max(1, Math.round(h * scale));
  canvas.width = background ? width : dw;
  canvas.height = background ? height : dh;
  const paint = canvas.getContext("2d", { willReadFrequently: true });
  paint.imageSmoothingQuality = "high";
  paint.drawImage(image, ...source, Math.floor((canvas.width - dw) / 2), Math.floor((canvas.height - dh) / 2), dw, dh);
  const pixels = paint.getImageData(0, 0, canvas.width, canvas.height);
  const colors = palette.colors.map(hex => hex.slice(1).match(/../g).map(value => parseInt(value, 16)));
  for (let i = 0; i < pixels.data.length; i += 4) {
    const r = pixels.data[i];
    const g = pixels.data[i + 1];
    const b = pixels.data[i + 2];
    if (pixels.data[i + 3] < 128 && !background) {
      pixels.data[i + 3] = 0;
      continue;
    }
    let match = colors[0];
    let distance = Infinity;
    for (const color of colors) {
      const next = 2 * (r - color[0]) ** 2 + 4 * (g - color[1]) ** 2 + 3 * (b - color[2]) ** 2;
      if (next < distance) { match = color; distance = next; }
    }
    pixels.data.set(match, i);
    pixels.data[i + 3] = 255;
  }
  paint.putImageData(pixels, 0, 0);
  return canvas;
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
  const stage = make("div", "scene-stage");
  const environment = make("canvas", "scene-environment");
  environment.setAttribute("aria-hidden", "true");
  const canvas = make("canvas", "scene-canvas");
  for (const layer of [environment, canvas]) {
    layer.width = width;
    layer.height = height;
  }
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", "场景地图。用方向键移动，靠近道具后按回车操作。");
  const status = make("p", "scene-status");
  status.setAttribute("role", "status");
  const footer = make("div", "scene-footer");
  const stations = make("div", "scene-stations");
  const actions = make("div", "scene-actions");
  footer.append(stations, actions);
  stage.append(environment, canvas);
  section.append(header, stage, status, footer);
  host.replaceChildren(section);
  const ctx = canvas.getContext("2d");
  const environmentContext = environment.getContext("2d", { alpha: false });
  ctx.imageSmoothingEnabled = environmentContext.imageSmoothingEnabled = false;
  const art = new Map();
  const buttons = new Map();
  const sprites = new Map();
  const stationVisuals = new Map();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let view, facts, playing = false, pending = false, disposed = false, localMessage = "";
  let motion, receivedAt = 0, selected, queued, held, frame = 0, version, artFailures = 0;
  let entities = [], environmentDirty = true, facing = 1;
  let actionKey = "", controlsState, loading = false, loadTimer;
  const walking = () => !!motion && motion.remainingMs > performance.now() - receivedAt;
  const blocked = (cell) => !cell.every((value, axis) => value >= 0 && value < view.size[axis]) ||
    view.walls.some(wall => same(wall, cell)) || view.stations.some(station => same(station.at, cell));
  const available = (station) => !loading && !walking() && !pending && station.use.some(cell => same(cell, motion.path.at(-1) ?? motion.cell));
  const currentStation = () => view.stations.find(station => station.id === selected && available(station)) ?? view.stations.find(available);

  function schedule() { if (!frame && !disposed) frame = requestAnimationFrame(draw); }

  function syncControls() {
    const travelling = walking();
    const state = [travelling, pending, loading, playing, selected, localMessage].join("/");
    if (state === controlsState) return;
    controlsState = state;
    const near = playing && currentStation();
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
    for (let index = entities.length - 1; index >= 0; index--) {
      const target = entities[index];
      const [x, y] = target.point;
      const [mx, my] = point;
      if (Math.abs(mx - x) > target.halfWidth || my > y + 2 || my < y - target.rise) continue;
      if (target.station) choose(target.station);
      return;
    }
    selected = undefined;
    localMessage = "";
    void walk(unproject(point));
    schedule();
  }

  function spriteContext(buffer, w, h) {
    buffer.width = w;
    buffer.height = h;
    const context = buffer.getContext("2d");
    context.imageSmoothingEnabled = false;
    return context;
  }

  function sprite(entity, palette) {
    const station = entity.station;
    const id = station ? entity.id : "barrier";
    const visual = stationVisuals.get(id);
    const image = station && art.get(station.assetId);
    const cached = sprites.get(id);
    if (cached && cached.key === visual?.key && cached.image === image) return cached.canvas;
    const buffer = cached?.canvas ?? document.createElement("canvas");
    const paint = spriteContext(buffer, spriteWidth, spriteHeight);
    if (station) drawStation(paint, station, spriteX, spriteY, image, visual.states, palette);
    else drawBarrier(paint, spriteX, spriteY, palette, view.theme);
    sprites.set(id, { canvas: buffer, key: visual?.key, image });
    return buffer;
  }

  function avatarSprite(palette, time, travelling, lit) {
    const pose = travelling && !reducedMotion.matches ? Math.round(Math.sin(time / 62) * 2) : 0;
    const image = art.get("avatar");
    const id = `avatar:${pose}:${facing}:${lit}`;
    const cached = sprites.get(id);
    if (!cached || cached.image !== image) {
      const buffer = cached?.canvas ?? document.createElement("canvas");
      const paint = spriteContext(buffer, avatarWidth, avatarHeight);
      drawAvatar(paint, avatarXOffset, avatarYOffset, view.theme, palette, pose, facing, lit, image);
      sprites.set(id, { canvas: buffer, image });
    }
    return sprites.get(id).canvas;
  }

  function avatarShadow(x, y, direction) {
    const id = `avatar-shadow:${direction}`;
    if (!sprites.has(id)) {
      const buffer = document.createElement("canvas");
      const paint = spriteContext(buffer, 24, 12);
      drawShadow(paint, 12, 5, 6, direction);
      sprites.set(id, { canvas: buffer });
    }
    ctx.drawImage(sprites.get(id).canvas, x - 12, y - 5);
  }

  function groundMarker(x, y, palette, useCell) {
    const id = useCell ? "marker:use" : "marker:station";
    if (!sprites.has(id)) {
      const buffer = document.createElement("canvas");
      const paint = spriteContext(buffer, 31, 17);
      const [a, b] = halfTile;
      const shape = diamond(15, 8, a - 2, useCell ? b - 1 : b - 2);
      if (useCell) polygon(paint, shape, `${palette.accent}36`);
      stroke(paint, [...shape, shape[0]], palette.accent);
      sprites.set(id, { canvas: buffer });
    }
    ctx.drawImage(sprites.get(id).canvas, x - 15, y - 8);
  }

  function objectLight(x, y, states) {
    const id = states.light ? "effect:lamp" : "effect:bloom";
    if (!sprites.has(id)) {
      const buffer = document.createElement("canvas");
      const paint = spriteContext(buffer, 65, 44);
      drawObjectLight(paint, 32, 29, states);
      sprites.set(id, { canvas: buffer });
    }
    ctx.drawImage(sprites.get(id).canvas, x - 32, y - 29);
  }

  function renderScene(time) {
    const palette = themes[view.theme] ?? themes.workshop;
    if (environmentDirty) {
      drawEnvironment(environmentContext, view, palette, art.get("background"));
      for (const { point } of entities) drawShadow(environmentContext, ...point, 11);
      environmentDirty = false;
    }

    ctx.clearRect(0, 0, width, height);
    const travelling = walking();
    const [xNow, yNow] = project(positionAt(motion, receivedAt, time));
    const [actorX, actorY] = [Math.round(xNow), Math.round(yNow)];
    if (travelling) {
      const [nextX] = project(positionAt(motion, receivedAt, time + 20));
      if (Math.abs(nextX - xNow) > 0.01) facing = Math.sign(nextX - xNow);
    }
    let lampX;
    for (const { id, point } of entities) {
      const states = stationVisuals.get(id)?.states;
      if (states?.light || states?.bloom) objectLight(...point, states);
      if (states?.light && Math.hypot(point[0] - actorX, (point[1] - actorY) * 1.6) < 36) lampX = point[0];
    }
    const active = view.stations.find(station => station.id === selected);
    for (const cell of active?.use ?? []) {
      const [x, y] = project(cell);
      groundMarker(x, y, palette, true);
    }
    if (active) {
      const [x, y] = project(active.at);
      groundMarker(x, y + 1, palette, false);
    }
    if (travelling) {
      for (const cell of motion.path) {
        const [x, y] = project(cell);
        rect(ctx, x - 1, y, 3, 1, palette.accent);
        rect(ctx, x, y - 1, 1, 3, palette.accent);
      }
    }
    avatarShadow(actorX, actorY, lampX !== undefined && actorX < lampX ? -1 : 1);
    const avatar = avatarSprite(palette, time, travelling, lampX !== undefined);
    let avatarDrawn = false;
    for (const entity of entities) {
      const [x, y] = entity.point;
      if (!avatarDrawn && actorY <= y) {
        ctx.drawImage(avatar, actorX - avatarXOffset, actorY - avatarYOffset);
        avatarDrawn = true;
      }
      ctx.drawImage(sprite(entity, palette), x - spriteX, y - spriteY);
    }
    if (!avatarDrawn) ctx.drawImage(avatar, actorX - avatarXOffset, actorY - avatarYOffset);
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
    if (walking()) schedule();
  }

  function onVisibility() {
    if (document.hidden) held = queued = undefined;
    else if (playing && !callbacks.busy()) void callbacks.resync();
  }

  canvas.addEventListener("keydown", onKey);
  canvas.addEventListener("keyup", event => { if (directions[event.key] || directions[event.key.toLowerCase()]) held = undefined; });
  canvas.addEventListener("blur", () => { held = undefined; });
  canvas.addEventListener("click", onClick);
  document.addEventListener("visibilitychange", onVisibility);

  return {
    update(next, activity, enabled, assetBase) {
      if (!view) {
        entities = [
          ...next.walls.map((cell, index) => ({ id: `wall-${index}`, point: project(cell), halfWidth: 11, rise: 14 })),
          ...next.stations.map(station => ({ id: station.id, point: project(station.at), station, halfWidth: 14, rise: 34 })),
        ].sort((left, right) => left.point[1] - right.point[1] || left.id.localeCompare(right.id));
      }
      view = next; facts = activity.view; playing = enabled;
      controlsState = undefined;
      for (const station of next.stations) {
        const states = Object.fromEntries(next.visualBindings.filter(binding => binding.stationId === station.id)
          .map(binding => [binding.display, facts.facts[binding.factIndex]?.value]).filter(([, value]) => value != null));
        stationVisuals.set(station.id, { states, key: JSON.stringify(states) });
      }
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
        environmentDirty = true;
        artFailures = next.art.assets.filter(asset => asset.state === "fallback").length;
        const generated = next.art.assets.filter(asset => asset.state === "generated");
        loading = generated.length > 0;
        if (loading) {
          const finish = () => {
            if (disposed || lock !== version || !loading) return;
            clearTimeout(loadTimer);
            artFailures += generated.length - art.size;
            loading = false;
            environmentDirty = true;
            schedule();
          };
          loadTimer = setTimeout(finish, 5000);
          const requests = generated.map(async asset => {
            const image = new Image();
            image.src = `${assetBase}/${asset.assetId}?v=${lock}`;
            await image.decode();
            if (disposed || lock !== version || !loading) return;
            const normalized = normalizeArtwork(image, asset.assetId, themes[next.theme] ?? themes.workshop);
            if (normalized) art.set(asset.assetId, normalized);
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
      sprites.clear();
      document.removeEventListener("visibilitychange", onVisibility);
      section.remove();
    },
  };
}
