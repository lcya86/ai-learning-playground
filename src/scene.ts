import { inGrid, pathsFrom } from "./navigation.ts";
import type { Cell } from "./navigation.ts";
import type { Scene } from "./rules.ts";
import type { World } from "./world.ts";
import { themes } from "../web/scene-palette.js";

export type StationKind = "console" | "probe" | "rack" | "lamp" | "can" | "plant";
type Station = { id: string; assetId: string; label: string; kind: StationKind; at: Cell; use: Cell[] };
type VisualBinding = { stationId: string; factIndex: number; display: "count" | "installed" | "light" | "wet" | "bloom" };
export type SceneMap = {
  version: 1; sceneId: string; place: string; theme: "space" | "garden" | "workshop";
  size: Cell; spawn: Cell; walls: Cell[]; stations: Station[];
  actionBindings: { actionIndex: number; stationId: string }[];
  visualBindings: VisualBinding[];
};
export type ArtSpec = { id: string; purpose: "background" | "character" | "prop"; prompt: string };

type StationSpec = { action: string; id: string; kind: StationKind; label: string; at: Cell; use: Cell;
  visuals: [label: string, display: VisualBinding["display"]][] };
const space: StationSpec[] = [
  { action: "检查旧电池", id: "probe", label: "检测台", kind: "probe", at: [1, 1], use: [1, 2], visuals: [] },
  { action: "装上备用电池", id: "rack", label: "电池架", kind: "rack", at: [7, 1], use: [7, 2], visuals: [["库存电池", "count"], ["已装电池", "installed"]] },
  { action: "点亮照明灯", id: "lamp", label: "照明灯", kind: "lamp", at: [8, 4], use: [7, 4], visuals: [["灯光", "light"]] },
];
const garden: StationSpec[] = [
  { action: "检查土壤", id: "probe", label: "湿度检测台", kind: "probe", at: [1, 1], use: [1, 2], visuals: [] },
  { action: "给花盆浇水", id: "can", label: "浇水台", kind: "can", at: [7, 1], use: [7, 2], visuals: [["剩余水量", "count"]] },
  { action: "观察幼苗", id: "plant", label: "育苗盆", kind: "plant", at: [8, 4], use: [7, 4], visuals: [["当前土壤湿度", "wet"], ["已观察幼苗", "bloom"]] },
];
const workshop: StationSpec[] = [
  { action: "检查旧电池", id: "meter", label: "电压表", kind: "probe", at: [0, 2], use: [1, 2], visuals: [] },
  { action: "装上备用电池", id: "parts", label: "备件架", kind: "rack", at: [5, 0], use: [5, 1], visuals: [["库存电池", "count"], ["已装电池", "installed"]] },
  { action: "点亮照明灯", id: "worklight", label: "工作灯", kind: "lamp", at: [8, 4], use: [7, 4], visuals: [["灯光", "light"]] },
];

export function validScene(scene: SceneMap, world: World) {
  const cells = [scene.spawn, ...scene.walls, ...scene.stations.map(station => station.at)];
  if (cells.some(cell => !inGrid(cell, scene.size)) || new Set(cells.map(String)).size !== cells.length) return false;
  const ids = new Set(scene.stations.map(station => station.id));
  if (ids.size !== scene.stations.length || new Set(scene.stations.map(station => station.assetId)).size !== ids.size) return false;
  const reachable = pathsFrom(scene, scene.spawn);
  if (scene.stations.some(station => !station.use.length || station.use.some(cell => !inGrid(cell, scene.size) ||
    !reachable.has(String(cell)) || Math.abs(cell[0] - station.at[0]) + Math.abs(cell[1] - station.at[1]) !== 1))) return false;
  const bindings = scene.actionBindings;
  return bindings.length === world.actions.length && new Set(bindings.map(binding => binding.actionIndex)).size === bindings.length &&
    bindings.every(({ actionIndex, stationId }) => Number.isInteger(actionIndex) && !!world.actions[actionIndex] && ids.has(stationId)) &&
    scene.visualBindings.every(({ stationId, factIndex }) => ids.has(stationId) && Number.isInteger(factIndex) &&
      !!world.facts[factIndex] && !world.facts[factIndex].hidden);
}

export function createScene(sceneId: string, story: Scene, world: World): SceneMap {
  const theme = /太空|飞船|星球|宇宙/.test(story.place) ? "space" : /花园|温室|农场|森林|苗/.test(story.place) ? "garden" : "workshop";
  const base = { version: 1, sceneId, place: story.place, theme, size: [9, 7], spawn: [4, 6] } as const;
  const table = theme === "space" ? space : theme === "garden" ? garden : workshop;
  const matched = table.length === world.actions.length && table.every(spec => world.actions.some(action => action.label === spec.action));
  const generic = world.actions.map((action, index): StationSpec => {
    const x = [0, 2, 4, 6, 8][index % 5];
    const y = index < 5 ? 0 : 5;
    return { action: action.label, id: `station-${index}`, label: action.label, kind: "console", at: [x, y], use: [x, y === 0 ? 1 : 4], visuals: [] };
  });
  function build(specs: StationSpec[], walls: Cell[]): SceneMap {
    const stations = specs.map(({ id, kind, label, at, use }) => ({ id, assetId: `${id}-art`, kind, label, at, use: [use] }));
    const visualBindings = specs.flatMap(spec => spec.visuals.flatMap(([label, display]) => {
      const factIndex = world.facts.findIndex(fact => fact.label === label && !fact.hidden);
      return factIndex < 0 ? [] : [{ stationId: spec.id, factIndex, display }];
    }));
    return { ...base, stations, walls, visualBindings, actionBindings: specs.map(spec => ({
      actionIndex: world.actions.findIndex(action => action.label === spec.action), stationId: spec.id,
    })).sort((a, b) => a.actionIndex - b.actionIndex) };
  }
  const candidate = build(matched ? table : generic, [[4, 2], [4, 3], ...(matched ? [[4, 4] as Cell] : [])]);
  if (validScene(candidate, world)) return candidate;
  const fallback = build(generic, []);
  if (!validScene(fallback, world)) throw new Error("No valid scene layout");
  return fallback;
}

export function artSpecs(scene: SceneMap, story: Scene): ArtSpec[] {
  const theme = themes[scene.theme];
  const style = `Original modern 16-bit pixel art for a small educational game. Coarse deliberate square pixel clusters, 2:1 isometric projection, hard edges, three-tone materials, key light from upper left. Shared theme palette: ${theme.colors.join(", ")}. No vector outlines, soft gradients, text, logos or UI.`;
  return [
    { id: "background", purpose: "background", prompt: `${style} Wide 320×192-style landscape for 「${story.place}」: ${theme.backdrop}. Keep the middle and bottom clear for the gameplay platform. No characters, stage, grid, or foreground interactive objects.` },
    { id: "avatar", purpose: "character", prompt: `${style} One playable sprite for 「${story.actor}」 in 「${story.place}」: ${theme.character}. Single full body, head and both feet visible, three-quarter view facing screen-right, strong silhouette legible at 22×27 pixels. Center over transparent background. No floor, shadow, border or other characters.` },
    ...scene.stations.slice(0, 3).map(station => ({ id: station.assetId, purpose: "prop" as const,
      prompt: `${style} One compact ${station.kind === "console" ? "workbench" : station.kind} for 「${station.label}」 in 「${story.place}」. Clear silhouette at 30×33 pixels. Whole object centered with base resting on a level plane and transparent background. No floor, shadow, light effects or status indicators.` })),
  ];
}
