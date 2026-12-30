import * as T from "./three.module.min.js";
import {
  painted,
  random,
  inCreek,
  creekAt,
  roadHeight,
  waterLevel,
  villageLawns,
  noiseGLSL,
} from "./island-effects.js";

const bark = "#593622",
  timber = "#875032",
  honey = "#d49a59",
  stone = "#96816a",
  ivory = "#fce7bc",
  red = "#bd4926";
const pi = Math.PI;
// Paint the underside first. Each tier has its own lit edge, so individual
// branches remain legible even after the texture has been mipmapped. The
// canopy is drawn with fine needles and leaflets instead of large blocks, so
// one texture pixel stays smaller than a screen pixel at the play camera.
function foliage(pine) {
  const SIZE = 1024,
    S = SIZE / 96;
  return painted(SIZE, (g) => {
    const r = random(pine ? 374 : 481);
    const tones = pine
      ? ["#223a39", "#2f4a46", "#456055", "#5d7762", "#7b9270", "#9dae81", "#c4cf95", "#e9efaa"]
      : ["#4f2c2b", "#6d3b34", "#8f5140", "#b36d4d", "#d18d62", "#ecb37f", "#ffda9e", "#fff4c7"];
    const paint = (light) => tones[Math.min(7, Math.max(0, Math.floor(light)))];
    const speck = (x, y, w, h, rot, c) => {
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(x * S, y * S, w * S, h * S, rot, 0, pi * 2);
      g.fill();
    };
    if (pine) {
      // Drooping spruce boughs, each built from fine fanning needles. Lower
      // whorls sit in deep shade; upper ones catch the pale gold sun.
      for (let i = 8; i >= 0; i--) {
        const sideOrder = i % 2 ? [1, -1] : [-1, 1];
        for (const side of sideOrder) {
          const length = 43 - i * 3.9;
          const start = 12 + i * 2.3 + r() * 3;
          const fall = 30 + i * 2.6 + r() * 5;
          const steps = 66;
          for (let j = 0; j <= steps; j++) {
            const u = j / steps;
            const x = 48 + side * (3 + length * u);
            const y = start + fall * (1.48 * u - 0.48 * u * u) - 7.5 * u ** 7;
            const lit = 1.1 + (side < 0 ? 1.05 : 0) + u * 2.45 + (8 - i) * 0.11 + r() * 1.1;
            // Dense dark bough mass keeps the interior from looking see-through.
            if (j % 2 === 0) {
              const tangent = Math.atan2(fall * (1.48 - 0.96 * u) / Math.max(0.12, length), side * length);
              speck(x, y + 0.34, 1.35 - 0.46 * u, 0.66 - 0.24 * u, tangent, paint(lit - 2.9));
              speck(x + side * 0.16, y + 0.78, 1.04 - 0.34 * u, 0.5 - 0.18 * u, tangent + side * 0.52, paint(lit - 2.35));
            }
            const needles = Math.max(7, Math.round((20 - 9 * u) * (0.78 + 0.46 * r())));
            for (let k = 0; k < needles; k++) {
              const len = (1.25 + r() * 2.85) * (1.06 - 0.28 * u);
              const angle = pi / 2 + (r() - 0.5) * 2.15 + (side < 0 ? 0.12 : -0.12);
              const px = x + Math.cos(angle) * len * 0.48;
              const py = y + Math.sin(angle) * len * 0.48;
              const tone = lit - (len / 3.8) * 2.05 + r() * 1.25;
              speck(px, py + 0.06, len, Math.max(0.065, 0.115 - 0.026 * u), angle, paint(tone - 1.35));
              speck(px, py, len * 0.9, Math.max(0.055, 0.09 - 0.02 * u), angle, paint(tone));
              if (r() < 0.36) speck(px - 0.08, py - 0.1, len * 0.45, 0.055, angle, paint(tone + 1.0));
            }
            if (j % 6 === 0) speck(x + side * 0.2, y + 0.12, 0.34, 0.16, side * 0.2, paint(lit - 1.5));
          }
        }
      }
      // Fine central leader and a few stray sunlit tips.
      for (let j = 0; j < 34; j++) {
        const u = j / 33;
        const x = 48 + Math.sin(j * 1.7) * (2.3 - u * 1.6);
        const y = 8 + u * 17;
        for (let k = 0; k < 7; k++) {
          const angle = pi / 2 + (k - 2) * 0.32 + r() * 0.2;
          speck(x + Math.cos(angle) * 0.5, y + Math.sin(angle) * 0.5, 0.68, 0.085, angle, paint(3.8 + u * 2.2 + r()));
        }
      }
      return;
    }
    // Broadleaf canopy: overlapping lobed sprays of small hand-shaped leaves.
    // Build a dark interior mass first so the silhouette has no pinholes.
    const clusters = [];
    for (let i = 0; i < 30; i++) {
      const a = i * 2.39996 + r() * 0.35;
      const rad = i < 12 ? 0.78 + r() * 0.18 : i < 22 ? 0.46 + r() * 0.2 : 0.12 + r() * 0.24;
      clusters.push({
        x: 46 + Math.cos(a) * rad * 28,
        y: 46 + Math.sin(a) * rad * 25,
        rad: 8.5 + r() * 5.5,
        light: 3.45 + (46 - Math.cos(a) * rad * 28) * 0.036 + (47 - Math.sin(a) * rad * 25) * 0.052 + r() * 1.15,
      });
    }
    clusters.sort((a, b) => b.y - a.y + (b.x - 48) * 0.22);
    for (const c of clusters) {
      for (let j = 0; j < 40; j++) {
        const a = r() * 2 * pi;
        const d = Math.sqrt(r()) * c.rad;
        const px = c.x + Math.cos(a) * d * 0.9;
        const py = c.y + Math.sin(a) * d * 0.76;
        const light = c.light - 1.8 - (py - c.y) * 0.12 - (px - c.x) * 0.05;
        speck(px + 0.16, py + 0.24, 0.95 + r() * 0.55, 0.56 + r() * 0.38, r() * pi, paint(light - 1.45));
        speck(px, py, 0.68 + r() * 0.4, 0.46 + r() * 0.26, r() * pi, paint(light - 0.35));
      }
      for (let j = 0; j < 190; j++) {
        const a = r() * 2 * pi;
        const d = Math.sqrt(r()) * c.rad;
        const px = c.x + Math.cos(a) * d * 0.95;
        const py = c.y + Math.sin(a) * d * 0.82;
        const rnd = r();
        const light = c.light - (py - c.y) * 0.13 - (px - c.x) * 0.055 + (rnd - 0.5) * 2.9;
        const rot = a + (r() - 0.5) * 1.9;
        const len = 0.28 + r() * 0.38;
        speck(px + 0.11, py + 0.16, len, 0.1 + r() * 0.14, rot, paint(light - 1.4));
        speck(px, py, len * 0.94, 0.11 + r() * 0.15, rot, paint(light));
        if (rnd > 0.56) speck(px - 0.1, py - 0.13, len * 0.52, 0.07, rot, paint(light + 1.15));
      }
    }
    // A few loose outer leaves soften the edge without filling the corners.
    for (let i = 0; i < 240; i++) {
      const a = r() * 2 * pi;
      const d = 31 + r() * 5.2;
      const px = 47 + Math.cos(a) * d,
        py = 46 + Math.sin(a) * d * 0.86;
      const light = 2.2 + (46 - px) * 0.035 + (46 - py) * 0.045 + r() * 1.7;
      speck(px, py, 0.32 + r() * 0.36, 0.13 + r() * 0.16, r() * pi, paint(light));
    }
  });
}
// Each blade follows a short curved taper. Broad blades fill the bottom,
// wispy seed stalks break the top silhouette, and the sides fade into turf.
function grassTuft(bloom) {
  const SIZE = 512;
  const map = painted(SIZE, (g) => {
    const rnd = random(bloom ? 2981 : 448);
    const S = SIZE / 128;
    const shades = ["#7c7d55", "#98a05f", "#abb56b", "#c0c882", "#d8dc96", "#eff0ac", "#fffed0"];
    const leaf = (x, y, w, h, c, rot = 0) => {
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(x, y, w * 0.5, h * 0.5, rot, 0, pi * 2);
      g.fill();
    };
    // Darker backing blades close the bottom of the clump.
    for (let j = 0; j < 28; j++) {
      const x = 14 + rnd() * 100;
      const spread = (x - 64) / 53;
      const base = 124 - rnd() * 12 - spread * spread * 8;
      const height = (26 + rnd() * 53) * (1 - 0.45 * spread * spread);
      const bend = spread * 13 + (rnd() - 0.5) * 24;
      for (let y = 0; y < height; y += 1.8) {
        const t = y / height;
        const u = x + bend * t * t;
        const w = Math.max(1.15, (2.8 + 2.3 * rnd()) * (1 - 0.82 * t * t));
        leaf(u * S, (base - y) * S, w * S, 3.1 * S, shades[Math.max(0, Math.min(2, Math.floor(rnd() * 2.4)))], bend * 0.012);
      }
    }
    // Foreground blades: thin, curved, with a sunlit edge and seed heads.
    for (let j = 0; j < 168; j++) {
      const x = 8 + rnd() * 112;
      const spread = (x - 64) / 55;
      const stem = j < 16;
      const height =
        (stem ? 76 + rnd() * 39 : (12 + 76 * rnd() ** 1.25) * (1 - j * 0.0022)) *
        (1 - 0.5 * spread * spread);
      const bend = spread * 13 + (rnd() - 0.5) * 26;
      const w = stem ? 1.15 : 1.25 + rnd() * 1.95;
      const base = 124 - (rnd() * 13 + spread * spread * 8);
      const light = rnd() * 2.3 - 0.85;
      for (let y = 0; y < height; y += 1.55) {
        const t = y / height;
        const u = x + bend * t * t;
        const level = Math.max(0, Math.min(6, Math.floor(light + t * 4.9 + rnd() * 0.32)));
        const width = Math.max(0.72, w * (1 - t * t * 0.94));
        leaf(u * S, (base - y) * S, width * S, 2.45 * S, shades[level], bend * 0.011);
        if (t > 0.48 && !stem)
          leaf((u - 0.34) * S, (base - y + 0.12) * S, width * 0.5 * S, 1.3 * S, shades[Math.min(6, level + 1)], bend * 0.011);
      }
      if (stem) {
        const a = x + bend,
          b = base - height;
        if (bloom && j % 2 === 0) {
          for (let p = 0; p < 5; p++) {
            const ang = (p / 5) * pi * 2 + 0.4;
            leaf((a + Math.cos(ang) * 2.8) * S, (b + Math.sin(ang) * 2.2) * S, 2.8 * S, 1.55 * S, "#fff7c8", ang);
          }
          leaf(a * S, b * S, 2.25 * S, 2.25 * S, "#fffce2");
          leaf(a * S, b * S, 1.25 * S, 1.25 * S, "#ea9e2b");
        } else {
          for (let i = 0; i < 5; i++) {
            const side = i % 2 ? 1 : -1;
            leaf((a + side * (0.4 + i * 0.36)) * S, (b - i * 2.1) * S, 2.1 * S, 1.1 * S, i === 4 ? "#fff9c8" : "#edcf81", side * 0.5);
          }
        }
      }
    }
  });
  return map;
}

function grassMaterial(clock, frost, bloom = false, walker = null) {
  const material = new T.MeshLambertMaterial({ map: grassTuft(bloom), alphaTest: 0.31, side: T.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.meadowTime = clock;
    shader.uniforms.frost = frost;
    if (walker) shader.uniforms.walker = walker;
    shader.vertexShader =
      "uniform float meadowTime, frost; uniform vec3 walker;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      vec3 base=instanceMatrix[3].xyz;
      float tip=uv.y*uv.y;
      transformed.y-=frost*uv.y*.34;
      float phase=dot(base.xz,vec2(-1.25,.48))+meadowTime*1.54;
      transformed.x+=tip*(sin(phase)*.091+.037*sin(phase*2.42+base.x));
      // Bend only the lifted blade tips away from A while the roots stay
      // anchored. The world-space push is converted through each instance's
      // rotated/scaled basis so the grass bends in a consistent direction.
      vec2 toWalker=base.xz-walker.xz;
      float dist=length(toWalker);
      float pressed=(1.-smoothstep(.16,1.04,dist))*tip;
      if(pressed>0.0001){
        vec2 dir=toWalker/max(dist,.0001);
        vec3 worldDir=vec3(dir.x,0.,dir.y);
        vec3 local=vec3(
          dot(worldDir,instanceMatrix[0].xyz)/max(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),1e-5),
          dot(worldDir,instanceMatrix[1].xyz)/max(dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),1e-5),
          dot(worldDir,instanceMatrix[2].xyz)/max(dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz),1e-5));
        transformed+=local*pressed*.19;
        transformed.y-=pressed*.045;
      }
    `
      );
    shader.fragmentShader =
      "uniform float frost;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.79,.86),frost*smoothstep(.06,.58,vMapUv.y));`
      );
  };
  return material;
}

export function haloTexture() {
  return painted(128, (g) => {
    g.scale(2, 2);
    const a = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    a.addColorStop(0, "#fff");
    a.addColorStop(0.32, "#ffffff6b");
    a.addColorStop(1, "#ffffff00");
    g.fillStyle = a;
    g.fillRect(0, 0, 64, 64);
  });
}

// Separate albedo maps. All brush marks are seeded and mipmapped once,
// not redrawn while the camera moves. The rim gives small masonry a bevel.
function surface(kind) {
  const wood = kind === "oak",
    tile = kind === "clay";
  const SIZE = 1024;
  const map = painted(SIZE, (g) => {
    const r = random(wood ? 451 : tile ? 513 : 577);
    const rect = (x, y, w, h, c) => {
      g.fillStyle = c;
      g.fillRect(Math.round(x) | 0, Math.round(y) | 0, Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
    };
    rect(0, 0, SIZE, SIZE, "#f4efe7");
    // Thousands of hairline pores sit inside the old brush marks, so the
    // surface reads as fine woven grain instead of large pixels.
    for (let i = 0; i < 12000; i++) {
      const x = r() * SIZE,
        y = r() * SIZE;
      const tint = i % 3 === 0 ? (i % 7 === 0 ? "#fffaf0aa" : "#fff6ea70") : i % 5 === 0 ? "#3f281e26" : "#56382c17";
      if (wood) {
        const l = 7 + r() * 62;
        for (let j = 0; j < l; j += 1)
          rect(x + j, y + Math.sin((x + j) * 0.031 + y * 0.013) * 2.1, 1, 1, tint);
      } else if (tile) {
        rect(x, y, 1 + r() * 3, 1 + r() * 7, tint);
      } else {
        rect(x, y, 1 + r() * 4, 1 + r() * 3, tint);
      }
    }
    if (wood) {
      for (let i = 0; i < 46; i++) {
        const x = r() * SIZE * 0.62 + 8,
          y = r() * SIZE * 0.88 + 8,
          len = 24 + r() * 110;
        for (let j = 0; j < len; j++) {
          const d = Math.sin((j / len) * Math.PI);
          rect(x + j, y - d * (4 + r() * 3), 1, 1 + r() * 2, "#623b2440");
          rect(x + j, y + d * (4 + r() * 3), 1, 1 + r() * 2, "#60322040");
        }
        if (i % 5 === 0) {
          g.strokeStyle = "#47261666";
          g.lineWidth = 2;
          g.beginPath();
          g.ellipse(x + len * 0.55, y, 7 + r() * 6, 4 + r() * 3, 0, 0, Math.PI * 2);
          g.stroke();
        }
      }
    } else if (!tile) {
      for (let j = 0; j < 9; j++) {
        let x = r() * SIZE,
          y = r() * SIZE;
        const n = 20 + Math.floor(52 * r());
        for (let i = 0; i < n; i++) {
          x += r() * 7 - 3.5;
          y += r() * 5 - 1.4;
          rect(x, y, 1 + r() * 2, 1 + r() * 2, "#36291738");
        }
      }
      for (let i = 0; i < 46; i++) rect(r() * SIZE, r() * SIZE, 2 + r() * 4, 1 + r() * 2, "#fff8e666");
    }
    const border = tile ? 12 : wood ? 4 : 8;
    rect(0, 0, SIZE, border, "#fffcf2bb");
    rect(0, 0, border, SIZE, "#fff7d071");
    rect(SIZE - border, 0, border, SIZE, "#40281967");
    rect(0, SIZE - border, SIZE, border, "#2e1f1679");
    if (tile) rect(0, SIZE - border - 16, SIZE, 16, "#ffeed069");
  });
  map.magFilter = T.LinearFilter;
  map.anisotropy = 8;
  return new T.MeshLambertMaterial({ map });
}
// A fractured block with a broad foot and a sloping, chipped shoulder.
// Keep normals flat across cuts and share this geometry across the island.
function outcrop() {
  const ring = [
    [0.48, 0.03, 0.19, 0.75],
    [0.34, 0.41, 0.21, 0.77],
    [-0.12, 0.48, 0.09, 0.61],
    [-0.5, 0.29, 0.26, 0.67],
    [-0.42, -0.24, 0.16, 0.78],
    [-0.17, -0.46, 0.28, 0.86],
    [0.38, -0.37, 0.1, 0.76],
  ];
  const foot = ring.map(([x, z]) => [x * 0.98, -0.5, z * 0.98]);
  const rim = ring.map(([x, z, y]) => [x, y, z]);
  const top = ring.map(([x, z, , s]) => [x * s - 0.045, 0.451 - x * 0.112 + z * 0.049, z * s + 0.021]);
  const faces = [];
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length;
    for (const [a, b] of [
      [foot, rim],
      [rim, top],
    ]) {
      faces.push(...a[i], ...b[i], ...a[j], ...b[i], ...b[j], ...a[j]);
    }
    if (i > 0 && j !== 0) faces.push(...top[0], ...top[j], ...top[i], ...foot[0], ...foot[i], ...foot[j]);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(faces, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Map bedding planes and seams in world coordinates so adjacent blocks
// share strata. A damp band follows the same water level as the reflections.
function stoneMaterial(frost) {
  const mat = new T.MeshLambertMaterial();
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.waterLevel = { value: waterLevel };
    shader.uniforms.frost = frost;
    shader.vertexShader =
      "varying vec3 vStone; varying vec2 vCut;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec2 center=instanceMatrix[3].xz;
        // Skew the cap slightly in a consistent direction for each rock.
        transformed.xz+=vec2(sin(center.x*15.+center.y),cos(center.y*12.))*(position.y+.5)*.079;
        vStone=(instanceMatrix*vec4(transformed,1.)).xyz;
        vCut=vec2(position.y+.5,normal.y);`
      );
    shader.fragmentShader =
      "uniform float waterLevel, frost; varying vec3 vStone; varying vec2 vCut;\n" +
      noiseGLSL +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
        vec3 p=floor(vStone*196.)/196.;
        vec2 face=vec2(p.x*.91+p.z*.57,p.y+.13*p.x-.28*p.z);
        float mottling=noise(p.xz*5.+p.y*2.);
        float grit=noise(face*36.);
        float grain=hash(floor(face*73.));
        float micro=noise(face*119.+p.y*3.1);
        float strata=face.y*6.+noise(face*3.)*.44+grit*.089;
        float ledge=fract(strata);
        float crack=abs(noise(vec2(face.x*4.1,face.y*1.82))-.56+.04*(grit-.5));
        float fissure=(1.-smoothstep(.005,.034,crack))*smoothstep(.28,.73,mottling);
        float cap=smoothstep(.32,.94,vCut.y);
        vec3 rock=diffuseColor.rgb;
        rock*=.63+.27*grit+.36*mottling+.19*grain+.075*micro;
        rock*=mix(vec3(.67,.65,.73),vec3(1.22,1.13,.98),vCut.x);
        rock*=1.-(.36*(1.-smoothstep(.0,.14,ledge))*(1.-cap)+.45*fissure);
        rock+=vec3(.073,.057,.033)*step(.942,ledge)*grit;
        float damp=vStone.y-waterLevel+.029*(grit-.5);
        float moss=smoothstep(.64,.76,mottling*.64+grit*.25+grain*.11+.09*cap);
        rock=mix(rock,vec3(.122,.153,.038)*(.6+grit),moss*.86*smoothstep(.09,.26,damp));
        float snow=frost*smoothstep(.13,.31,damp)*smoothstep(.66,.82,cap*.68+grit*.21+mottling*.22);
        rock=mix(rock,vec3(.68,.74,.78)*(.8+.22*grit),snow);
        diffuseColor.rgb=rock*mix(vec3(.36,.52,.61),vec3(1.),smoothstep(.024,.125,damp));`
      );
  };
  return mat;
}

// Each repeated shape shares a growing GPU buffer. Refill it only when a
// new world snapshot arrives, including item pickup, growth and tide changes.
export function village(scene, focus, clock, waterContact, walker = null) {
  const card = new T.PlaneGeometry();
  const solids = reveal(surface("oak"), "wood");
  const granite = surface("granite");
  const lit = reveal(new T.MeshBasicMaterial(), "gem");
  const leafy = (map) => new T.MeshLambertMaterial({ map, alphaTest: 0.43, side: T.DoubleSide });
  // Dither only foreground occluders that stand above A's feet and between
  // the camera and A. Low bridge stones, grass and pickups stay solid, and
  // the identity of an instance never changes, nor does the tree's shadow.
  function reveal(material, key, sway = false) {
    const baseCompile = material.onBeforeCompile;
    const baseKey = material.customProgramCacheKey?.();
    material.customProgramCacheKey = () => "reveal-" + key + "-" + (sway ? "sway" : "still") + "-" + (baseKey || "");
    material.onBeforeCompile = (shader, renderer) => {
      if (baseCompile) baseCompile.call(material, shader, renderer);
      if (sway) {
        shader.uniforms.breezeTime = clock;
        shader.vertexShader =
          "uniform float breezeTime;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
          vec3 root = instanceMatrix[3].xyz;
          float phase = dot(root.xz,vec2(-1.25,.48)) + breezeTime*1.54;
          float gust = sin(phase)+.36*sin(phase*2.1+root.y*1.8);
          float flex = .008 + .027*position.y*position.y + .019*position.x*position.x;
          transformed.x += gust*flex;
          transformed.y += cos(phase+position.x*3.)*flex*.49;`
          );
      }
      shader.uniforms.focus = { value: focus };
      shader.vertexShader =
        "uniform vec3 focus; varying vec3 toA; varying float revealY;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `#include <project_vertex>
        vec3 anchor=(viewMatrix*vec4(focus,1.)).xyz;
        toA=vec3(mvPosition.xy-anchor.xy*(mvPosition.z/anchor.z), mvPosition.z-anchor.z);
        #ifdef USE_INSTANCING
        revealY=(modelMatrix*instanceMatrix*vec4(transformed,1.)).y;
        #else
        revealY=(modelMatrix*vec4(transformed,1.)).y;
        #endif`
        );
      shader.fragmentShader =
        "varying vec3 toA; varying float revealY; uniform vec3 focus;\n" +
        shader.fragmentShader.replace(
          "#include <alphatest_fragment>",
          `#include <alphatest_fragment>
        float cover=(1.-smoothstep(.57,1.3,length(toA.xy)))*smoothstep(.33,.98,toA.z);
        float footY=focus.y-.42;
        cover*=smoothstep(footY+.22,footY+.66,revealY);
        float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        // Full clearance in the middle of the band: stacked leaf cards
        // would otherwise each leave a few speckles on top of A.
        if(dither<cover*1.58)discard;`
        );
    };
    return material;
  }
  const halo = haloTexture();
  const pool = [];
  let propHeight = 0;
  const transform = new T.Object3D(),
    tint = new T.Color();
  function batch(geo, mat, cast = true, receive = true) {
    let mesh;
    function allocate(capacity) {
      const old = mesh;
      mesh = new T.InstancedMesh(geo, mat, capacity);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      if (old) {
        mesh.instanceMatrix.array.set(old.instanceMatrix.array);
        mesh.setColorAt(0, tint);
        mesh.instanceColor.array.set(old.instanceColor.array);
        mesh.count = old.count;
        scene.remove(old);
        old.dispose();
      }
    }
    allocate(128);
    pool.push(() => mesh);
    return (x, y, z, w, h, d, c, rx = 0, ry = 0, rz = 0) => {
      if (mesh.count === mesh.instanceMatrix.count) allocate(mesh.count * 2);
      transform.position.set(x, y + propHeight, z);
      transform.scale.set(w, h, d);
      transform.rotation.set(rx, ry, rz, "YXZ");
      transform.updateMatrix();
      mesh.setMatrixAt(mesh.count, transform.matrix);
      mesh.setColorAt(mesh.count++, tint.set(c));
    };
  }
  const cube = new T.BoxGeometry();
  const box = batch(cube, solids),
    gem = batch(cube, lit, false, false);
  const masonry = granite.clone();
  masonry.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 masonryPoint;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      masonryPoint=(instanceMatrix*vec4(transformed,1.)).xyz;`
      );
    shader.fragmentShader =
      "varying vec3 masonryPoint;\n" +
      noiseGLSL +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
      vec3 p=floor(masonryPoint*196.)/196.;
      vec2 plane=p.xy+p.z*vec2(.37,.89);
      float fleck=noise(plane*31.);
      float stain=noise(plane*5.);
      float micro=noise(plane*97.+p.y);
      vec2 edge=min(vMapUv,1.-vMapUv);
      float joint=1.-smoothstep(.01,.074,min(edge.x,edge.y));
      float lichen=smoothstep(.69,.85,stain*.65+fleck*.35+.072*joint)*(1.-smoothstep(.02,.7,p.y));
      diffuseColor.rgb*=.67+.31*fleck+.33*stain+.13*hash(plane)+.055*micro;
      diffuseColor.rgb*=1.-joint*(.28+.46*fleck);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.18,.047),lichen*.79);`
      );
  };
  reveal(masonry, "masonry");
  const brick = batch(cube, masonry);
  const shingle = batch(cube, reveal(surface("clay"), "clay"));
  // Pickups and flowers keep their recognizable silhouettes.
  const rock = batch(new T.DodecahedronGeometry(0.5), granite);
  const frost = { value: 0 };
  const stoneMesh = batch(outcrop(), reveal(stoneMaterial(frost), "stone"));
  function boulder(x, y, z, w, h, d, ...style) {
    stoneMesh(x, y, z, w, h, d, ...style);
    if (Math.abs(y + propHeight - waterLevel) < h * 0.5) waterContact(x, z, w, d);
  }
  const drum = batch(new T.CylinderGeometry(0.5, 0.5, 1, 10), solids);
  const trunk = batch(new T.CylinderGeometry(0.39, 0.55, 1, 8), solids);
  const limb = batch(cube, solids);
  const cone = batch(new T.CylinderGeometry(0.04, 0.5, 1, 10), solids);
  const leaf = batch(card, reveal(leafy(foliage(false)), "leaf", true)),
    fir = batch(card, reveal(leafy(foliage(true)), "fir", true));
  const blades = batch(card, grassMaterial(clock, frost, false, walker), false);
  const florets = batch(card, grassMaterial(clock, frost, true, walker), false);
  function tuft(x, y, z, w, h, d, c, rx = 0, ry = -0.32) {
    // Lean into the light and break up straight lower edges at ground level.
    const skew = Math.sin(x * 36 + z * 17);
    blades(x, y + 0.018 * h, z, w * 1.11, h * 1.21, d, c, rx - 0.29, ry + skew * 0.31, skew * 0.083);
  }
  const glow = batch(
    card,
    new T.MeshBasicMaterial({ map: halo, transparent: true, depthWrite: false, blending: T.AdditiveBlending }),
    false,
    false
  );
  const shade = batch(
    card,
    new T.MeshBasicMaterial({ map: halo, transparent: true, depthWrite: false, opacity: 0.79 }),
    false,
    false
  );
  const shadow = (x, z, w, d) => shade(x, 0.012, z, w, d, 1, "#25130e", -pi / 2);
  const shine = (x, y, z, w) => glow(x, y, z, w, w, 1, "#ffaf39", -0.57, -0.32);
  let r, palette, winter;
  const choose = (a) => a[Math.floor(r() * a.length)];
  function tree(x, z, h, pine) {
    const s = h / 2.85;
    shadow(x, z, 2.93 * s, 2.12 * s);
    trunk(x, h * (pine ? 0.25 : 0.29), z, s * 0.236, h * (pine ? 0.5 : 0.58), s * 0.236, "#68402a");
    for (let j = 0; j < 5; j++) {
      const angle = j * 1.257;
      const dx = Math.sin(angle),
        dz = Math.cos(angle);
      limb(
        x + 0.146 * dx * s,
        0.116 * s,
        z + 0.146 * dz * s,
        0.092 * s,
        0.39 * s,
        0.1 * s,
        j % 2 ? bark : "#473326",
        -0.72,
        angle
      );
      limb(
        x + 0.112 * dx * s,
        h * (pine ? 0.105 : 0.22),
        z + 0.112 * dz * s,
        0.049 * s,
        h * (pine ? 0.21 : 0.42),
        0.049 * s,
        j % 2 ? "#38291e" : "#905a35"
      );
    }
    if (!pine)
      for (const i of [-1, 1]) {
        const fork = h * (0.36 + 0.032 * Math.sin(x * z + i));
        limb(x + i * 0.21 * s, fork, z, 0.115 * s, 0.76 * s, 0.106 * s, bark, 0, 0, -i * 0.85);
        limb(x + i * 0.463 * s, fork + 0.37 * s, z, 0.085 * s, 0.48 * s, 0.078 * s, bark, 0, 0, -i * 0.26);
      }
    if (pine) {
      for (let i = 0; i < 6; i++) {
        const w = (2.08 - 0.272 * i) * s,
          y = h * (0.339 + i * 0.119);
        const c = winter && i > 1 ? "#d1ebff" : ["#4d6e61", "#637e57", "#71885b", "#8c9f64", "#9cb677", "#bbc678"][i];
        const lean = 0.066 * Math.sin(x * 4 + z + i * 8);
        fir(x - 0.058 * s, y, z + (0.29 - i * 0.047) * s, w, (1.18 - 0.052 * i) * s, 1, c, -0.36, -0.33, lean);
        fir(x, y, z, w * 0.81, 1.06 * s, 1, c, -0.29, 0.72, -lean);
      }
    } else {
      const c = choose([palette.leaves, palette.leaves, palette.flowers]);
      for (let j = 0; j < 16; j++) {
        const a = j * 2.4 + x * 1.8 + z,
          rad = j < 7 ? 0.62 : j < 12 ? 0.44 : j < 15 ? 0.26 : 0;
        const w = (0.66 + r() * 0.39) * s;
        const shade = 0.75 + j * 0.068 + 0.36 * r() - 0.36 * Math.sin(a);
        const tone = tint.set(winter ? "#b6d9ff" : c).multiplyScalar(shade);
        leaf(
          x + Math.sin(a) * rad * s,
          h * ((j < 7 ? 0.515 : j < 12 ? 0.684 : j < 15 ? 0.815 : 0.924) + 0.088 * (r() - 0.5)),
          z + Math.cos(a) * rad * s,
          w,
          w * 0.91,
          1,
          tone,
          -0.28,
          -0.34,
          r() * 0.56 - 0.28
        );
      }
    }
  }
  // Separate the village footpaths from the beach with planted borders.
  // Keep fixed landmarks clear and use the same variation seed on every visit.
  function meadow(x, z, seed, home, grassland) {
    // A separate stream leaves item positions and tree silhouettes unchanged.
    const rnd = random(seed ^ 0x827b025);
    const dx = x - home[0],
      dz = z - home[1];
    const patches = villageLawns.filter(([a, b, w, h]) => Math.abs(a - dx) < w + 0.55 && Math.abs(b - dz) < h + 0.55);
    if (!grassland && !patches.length) return;
    for (let i = 0; i < (patches.length ? 26 : 7); i++) {
      const a = x + rnd() - 0.5,
        b = z + rnd() - 0.5;
      const edge = patches.some(([u, v, w, h]) => ((a - home[0] - u) / w) ** 2 + ((b - home[1] - v) / h) ** 2 < 1.02);
      if (!edge && !grassland) continue;
      if (inCreek(a, b) || roadHeight(a, b) > 0) continue;
      if (
        !edge &&
        ((Math.abs(b - 160) < 0.56 && a > 27 && a < 37) || (Math.abs(a - 30) < 0.55 && b > 156 && b < 162))
      )
        continue;
      const patch = 0.5 + 0.24 * Math.sin(4.4 * a + 1.8 * b) + 0.23 * Math.sin(7.4 * b - 3.4 * a);
      const h = (0.078 + 0.126 * patch) * (0.65 + rnd());
      const c = tint.set(winter ? "#dfdfa8" : palette.grass).multiplyScalar(1.26 + 0.97 * rnd());
      tuft(a, h * 0.46, b, 0.21 + rnd() * 0.28, h, 1, c);
      if (!winter && patch > 0.46 && rnd() < (edge ? 0.115 : 0.042))
        florets(a, 0.132, b, 0.39, 0.29, 1, "#fff5cf", -0.28, -0.4);
    }
  }
  function verge(x, z, w, d) {
    shadow(x, z, w * 1.37, d * 1.64);
    for (let j = 0; j < Math.ceil(w * d * 36); j++) {
      const angle = r() * pi * 2,
        radius = Math.sqrt(r());
      const a = x + w * 0.5 * radius * Math.cos(angle),
        b = z + d * 0.5 * radius * Math.sin(angle);
      const h = 0.094 + (0.38 - 0.22 * radius) * r();
      tuft(
        a,
        h * 0.47,
        b,
        0.25 + r() * 0.32,
        h,
        1,
        choose([palette.grass, "#ccbd66", palette.flowers, "#b9ba52"]),
        -0.1,
        -0.28
      );
      if (r() < 0.07) flower(a, b, choose([ivory, "#faca52", "#fff9dc"]));
    }
    for (let j = 0; j < w * 1.74; j++) {
      const a = x + (r() - 0.5) * w * 0.76,
        b = z + (r() - 0.5) * d * 0.58;
      leaf(
        a,
        0.15 + r() * 0.18,
        b,
        0.36 + r() * 0.36,
        0.33 + r() * 0.26,
        1,
        choose([palette.leaves, palette.flowers, palette.grass]),
        -0.35,
        -0.32
      );
    }
  }
  function bench(x, z) {
    shadow(x, z, 2.14, 0.82);
    for (const j of [-1, 1]) {
      for (const k of [-1, 1]) box(x + j * 0.54, 0.16, z + k * 0.17, 0.064, 0.32, 0.078, bark);
      box(x + j * 0.54, 0.42, z - 0.22, 0.076, 0.74, 0.09, "#382d25", -0.16);
      box(x + j * 0.54, 0.45, z, 0.082, 0.067, 0.52, bark);
    }
    for (let i = -1; i <= 1; i++) {
      box(x, 0.32, z + i * 0.14, 1.32, 0.074, 0.125, timber);
      box(x, 0.584 + i * 0.122, z - 0.237 - i * 0.02, 1.32, 0.108, 0.071, i === 1 ? "#a46a3f" : timber, -0.16);
    }
  }
  function villageEdges(x, z) {
    if (z === 162 && x === 27) {
      tree(25.52, 162.07, 3.03, false);
      bench(27.65, 162.51);
      barrel(28.61, 162.53);
      verge(26.8, 162.09, 2.7, 1.13);
    }
    if (z === 165 && x === 29) {
      fence(27.23, 164.69, 4);
      verge(28.25, 164.92, 3.96, 1.37);
      tree(24.72, 164.91, 3.54, true);
    }
    if (z === 165 && x === 31) {
      verge(30.8, 164.83, 1.79, 0.95);
      boulder(30.29, 0.14, 164.94, 0.74, 0.62, 0.76, stone, 0.2, -0.36);
    }
    if (z === 162 && x === 35) {
      fence(34.22, 161.9, 3);
      verge(35.05, 162.16, 2.46, 0.95);
      barrel(36.55, 162.04);
    }
    if (z === 162 && x === 37) tree(37.08, 161.51, 3.74, true);
    if (z === 163 && x === 36) verge(35.68, 163.24, 2.17, 0.74);
    if (z === 158 && x === 35) {
      tree(35.46, 157.68, 3.75, true);
      fence(34.6, 158.61, 3);
    }
    if (z === 157 && x === 28) tree(27.66, 157.22, 3.12, true);
    if (z === 158 && x === 37) tree(37.33, 158.24, 3.65, false);
    if (z === 155 && x >= 26 && x <= 40 && x % 2 === 0) tree(x - 0.32, z + 0.35, 2.52 + r() * 1.25, x % 4 === 0);
  }
  function fence(x, z, n) {
    for (let j = 0; j <= n; j++) {
      box(x + j * 0.64, 0.27, z, 0.112, 0.55, 0.108, timber);
      box(x + j * 0.64, 0.56, z, 0.118, 0.04, 0.118, honey);
      if (j) for (const y of [0.19, 0.4]) box(x + j * 0.64 - 0.32, y, z, 0.66, 0.079, 0.065, bark);
    }
  }
  function barrel(x, z) {
    drum(x, 0.23, z, 0.39, 0.46, 0.39, timber);
    for (const y of [0.07, 0.36, 0.45]) drum(x, y, z, 0.41, 0.039, 0.41, "#413528");
    drum(x, 0.47, z, 0.34, 0.017, 0.34, honey);
  }
  function lamp(x, z) {
    shadow(x, z, 0.63, 0.55);
    box(x, 0.84, z, 0.091, 1.66, 0.096, bark);
    brick(x, 0.105, z, 0.213, 0.21, 0.211, "#9b8465");
    for (const h of [0.24, 0.35, 1.47, 1.65]) box(x, h, z, 0.121, 0.047, 0.13, "#493728");
    box(x + 0.16, 1.56, z, 0.51, 0.078, 0.105, timber);
    box(x + 0.1, 1.405, z, 0.054, 0.31, 0.06, bark, 0, 0, -0.72);
    box(x + 0.338, 1.444, z, 0.028, 0.243, 0.029, "#3d2b22");
    cone(x + 0.338, 1.296, z, 0.316, 0.155, 0.316, "#472e20");
    for (const y of [0.897, 1.225]) box(x + 0.338, y, z, 0.242, 0.044, 0.24, "#4b332a");
    gem(x + 0.338, 1.064, z, 0.163, 0.264, 0.154, "#ffdb81");
    for (const i of [-1, 1])
      for (const j of [-1, 1]) box(x + 0.338 + i * 0.088, 1.062, z + j * 0.086, 0.023, 0.323, 0.023, bark);
    shine(x + 0.306, 1.067, z + 0.129, 1.08);
    shine(x + 0.29, 1.067, z + 0.134, 0.48);
  }
  function house(x, z, bright, greenhouse, crop) {
    const frame = greenhouse ? "#c6ae83" : "#513526";
    const wall = greenhouse ? "#548c78" : "#f4dfbf";
    shadow(x, z, 3.9, 2.7);
    brick(x, 0.65, z, 2.26, 1.3, 1.52, wall);
    for (let i = 0; i < 8; i++)
      brick(x - 0.99 + i * 0.282, 0.1, z + 0.78, 0.27, 0.2, 0.15, choose([stone, "#ae9072", "#c0a28a"]));
    for (const y of [0.24, 1.26]) box(x, y, z, 2.36, 0.093, 1.62, frame);
    for (const j of [-1, 1]) {
      for (const k of [-1, 1]) box(x + 1.11 * j, 0.68, z + 0.765 * k, 0.115, 1.35, 0.11, frame);
      box(x + j * 1.08, 1.29, z, 0.084, 1.08, 1.08, wall, pi / 4);
      box(x + j * 1.14, 1.53, z, 0.105, 0.75, 0.095, frame);
      for (const side of [-1, 1]) {
        box(x + j * 1.145, 1.43, z + 0.36 * side, 0.1, 0.53, 0.077, frame, 0.68 * side);
      }
      box(x, 1.58, z + j * 0.44, 2.72, 0.135, 1.29, frame, j * 0.68);
      for (let i = 0; i < 7; i++)
        for (let k = 0; k < 13; k++) {
          const c = greenhouse
            ? choose(["#92c9bb", "#78b5a5", "#a6d7bd"])
            : winter && i < 4
            ? "#f8f7f1"
            : choose(["#945b38", "#835032", "#b88154", "#78402a", "#96613d"]);
          shingle(
            x + (k - 6) * 0.205 + (i % 2) * 0.027,
            2.062 - i * 0.108,
            z + j * (0.048 + i * 0.143),
            0.201,
            0.074,
            0.203,
            c,
            j * 0.468
          );
        }
      box(x + j * 1.35, 1.605, z + 0.45, 0.09, 0.15, 1.32, frame, 0.68);
      box(x + j * 1.35, 1.605, z - 0.45, 0.09, 0.15, 1.32, frame, -0.68);
    }
    box(x, 2.1, z, 2.82, 0.108, 0.16, frame);
    for (let j = -6; j <= 6; j++)
      shingle(x + j * 0.21, 2.156, z, 0.204, 0.095, 0.205, greenhouse ? frame : "#b57d53");
    if (!greenhouse) {
      for (const i of [-1, 1]) {
        for (let j = 0; j < 6; j++) {
          brick(
            x + 1.088 * i,
            0.137 + j * 0.174,
            z + 0.747,
            0.18,
            0.168,
            0.19,
            choose(["#958674", "#c3ab90", "#bda386"])
          );
        }
        box(x + 0.343 * i, 0.744, z + 0.814, 0.071, 1.134, 0.101, frame);
        box(x + 0.697 * i, 1.16, z + 0.824, 0.716, 0.072, 0.081, frame);
        box(x + 0.74 * i, 0.414, z + 0.891, 0.68, 0.08, 0.179, timber);
        box(x + 0.74 * i, 0.362, z + 0.888, 0.534, 0.075, 0.169, frame);
      }
      for (let j = -4; j <= 4; j++) box(x + j * 0.276, 1.23, z + 0.864, 0.093, 0.125, 0.23, frame);
      for (let j = 0; j < 5; j++) brick(x - 1.118, 0.112, z + j * 0.34 - 0.68, 0.175, 0.23, 0.324, "#a79881");
      for (const i of [-1, 1]) {
        box(x - 1.161, 0.794, z + 0.42 * i, 0.105, 0.635, 0.42, frame);
        for (const j of [-1, 1])
          for (const k of [-1, 1])
            (bright ? gem : box)(
              x - 1.221,
              0.79 + j * 0.136,
              z + 0.42 * i + k * 0.081,
              0.045,
              0.219,
              0.121,
              bright ? "#fcba62" : "#51676c"
            );
        box(x - 1.223, 0.46, z + 0.42 * i, 0.175, 0.082, 0.49, timber);
      }
    }
    if (greenhouse) {
      for (let i = -3; i <= 3; i++) {
        box(x + 0.31 * i, 0.76, z + 0.79, 0.036, 1, 0.05, frame);
        box(x + 0.31 * i, 1.74, z + 0.49, 0.048, 0.05, 1.23, frame, 0.65);
      }
      if (crop !== "empty")
        for (let i = -2; i <= 2; i++) {
          tuft(x + i * 0.32, 0.47, z + 0.91, 0.4, 0.55, 1, "#8eb52f");
          if (crop === "bloom") gem(x + i * 0.32, 0.66, z + 0.91, 0.14, 0.14, 0.14, "#ffac52");
        }
      return;
    }
    // Projecting attic window, diagonal bargeboards and overlapping eaves.
    box(x - 0.42, 1.74, z + 0.51, 0.48, 0.44, 0.35, ivory);
    box(x - 0.42, 1.74, z + 0.7, 0.27, 0.31, 0.05, bark);
    for (const side of [-1, 1]) {
      box(x - 0.42 + side * 0.048, 1.74, z + 0.73, 0.065, 0.2, 0.04, bright ? honey : stone);
      box(x - 0.42 + side * 0.17, 1.99, z + 0.48, 0.48, 0.074, 0.59, timber, 0, 0, -side * 0.66);
      box(x - 0.42 + side * 0.17, 1.98, z + 0.79, 0.48, 0.072, 0.052, bark, 0, 0, -side * 0.66);
    }
    for (let j = 0; j < 6; j++)
      brick(x + 0.79, 1.7 + j * 0.14, z - 0.24, 0.35, 0.135, 0.36, j % 2 ? stone : "#735240");
    brick(x + 0.79, 2.53, z - 0.24, 0.45, 0.12, 0.45, "#bc9977");
    box(x, 0.59, z + 0.8, 0.59, 1.12, 0.088, bark);
    for (let i = -2; i <= 2; i++) box(x + i * 0.09, 0.56, z + 0.86, 0.084, 0.99, 0.055, timber);
    for (const y of [0.3, 0.88]) box(x, y, z + 0.9, 0.46, 0.054, 0.064, bark);
    gem(x + 0.15, 0.59, z + 0.94, 0.06, 0.06, 0.06, honey);
    box(x, 0.06, z + 0.99, 0.79, 0.12, 0.35, stone);
    for (const j of [-0.73, 0.73]) {
      box(x + j, 0.76, z + 0.8, 0.6, 0.7, 0.07, frame);
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          (bright ? gem : box)(
            x + j + 0.124 * a,
            0.75 + 0.145 * b,
            z + 0.84,
            0.194,
            0.233,
            0.042,
            bright ? "#ffcd63" : "#455664"
          );
        }
      if (bright) shine(x + j, 0.76, z + 0.91, 1.06);
      box(x + j, 0.41, z + 0.87, 0.7, 0.085, 0.18, timber);
    }
    box(x + 1.15, 0.77, z, 0.05, 0.62, 0.64, frame);
    for (const j of [-1, 1]) box(x + 1.19, 0.77, z + j * 0.13, 0.04, 0.49, 0.21, "#533d30");
    barrel(x + 1.5, z + 0.48);
    barrel(x + 1.68, z + 0.02);
    fence(x - 2.7, z + 0.93, 2);
    fence(x + 1.45, z - 0.78, 2);
    lamp(x - 1.89, z + 1.21);
    for (let j = -2; j <= 2; j++)
      for (let k = 0; k < 3; k++)
        brick(
          x + j * 0.257,
          0.024,
          z + 1.17 + k * 0.223,
          0.248,
          0.069,
          0.217,
          choose(["#baa285", "#c6ad90", "#ac976c"])
        );
  }

  function stoneRoad() {
    const mortar = "#493e35",
      coping = ["#c7b18d", "#e0c9a0", "#bea884", "#cfbda1"];
    const mason = () => choose(["#978a77", "#a69e88", "#bdae95", "#8d8275", "#ad9e81", "#928a7e"]);
    const span = 2.2;
    for (let i = -10; i <= 10; i++) {
      const x = 32 + (i * span) / 10;
      const y = roadHeight(x, 160);
      const tilt = Math.atan((-1.28 * (x - 32)) / (span * span));
      brick(x, y - 0.099, 160, 0.256, 0.164, 1.55, mortar, 0, 0, tilt);
      for (let j = -2; j <= 2; j++) {
        const u = x + (j % 2) * 0.048;
        brick(u, roadHeight(u, 160) - 0.032, 160 + j * 0.257, 0.218, 0.084, 0.248, choose(coping), 0, 0, tilt);
      }
    }
    // Wedge-shaped voussoirs on both faces, a continuous vault underneath,
    // staggered masonry and light capstones following the grade of the deck.
    for (let j = 0; j < 21; j++) {
      const a = ((j + 0.5) * Math.PI) / 21;
      const tilt = Math.atan2(0.67 * Math.cos(a), -1.31 * Math.sin(a));
      const x = 32 + 1.31 * Math.cos(a),
        y = waterLevel + 0.67 * Math.sin(a);
      brick(x, y, 160, 0.224, 0.273, 1.46, mortar, 0, 0, tilt);
      for (const side of [-1, 1]) {
        brick(
          x,
          y,
          160 + side * 0.721,
          0.142 + 0.056 * Math.sin(a),
          j === 10 ? 0.36 : 0.295,
          0.18,
          choose(coping),
          0,
          0,
          tilt
        );
      }
    }
    for (const side of [-1, 1]) {
      const z = 160 + side * 0.69;
      for (let i = -7; i <= 7; i++) {
        const u = i * 0.29,
          x = 32 + u,
          y = roadHeight(x, 160),
          tilt = Math.atan((-1.28 * u) / (span * span));
        const underside = waterLevel + 0.67 * Math.sqrt(Math.max(0, 1 - (u / 1.31) ** 2));
        brick(x, (underside + y) / 2, z, 0.319, y - underside + 0.095, 0.195, mortar);
        for (let k = 0; k < 5; k++) {
          const h = y - 0.103 - k * 0.158;
          if (h < underside + 0.11) break;
          brick(x + (k % 2) * 0.062, h, z, 0.28, 0.15, 0.23, mason(), 0, 0, tilt);
        }
        brick(x, y + 0.103, z, 0.278, 0.186, 0.25, mason(), 0, 0, tilt);
        brick(x, y + 0.255, z, 0.28, 0.113, 0.284, choose(coping), 0, 0, tilt);
      }
      for (const i of [-1, 1]) {
        const x = 32 + i * 2.12;
        brick(x, 0.135, z, 0.33, 0.52, 0.32, "#98836a");
        brick(x, 0.431, z, 0.42, 0.135, 0.42, choose(coping));
        brick(x, 0.512, z, 0.34, 0.048, 0.34, "#ead8ae");
      }
    }
    lamp(29.58, 160.93);
    lamp(34.47, 160.61);
  }
  function creekBank(z) {
    const y = waterLevel;
    for (let j = -2; j <= 2; j++) {
      const b = z + j * 0.2;
      if (b < 155.5 || b > 165.42) continue;
      for (const side of [-1, 1]) {
        if (side === 1 && b > 164.41) continue;
        const a = creekAt(b)[side === 1 ? 1 : 0];
        const w = 0.35 + r() * 0.21;
        const top = 0.051 + r() * 0.091;
        const c = choose(["#b29d80", "#887863", "#94876c", "#b8a381", "#6b6056"]);
        brick(a, y * 0.5 - 0.075, b, w * 0.64, 0.35, 0.36, "#62584b", 0, r() * 0.29);
        boulder(a, y * 0.47, b, w, 0.48 + top, 0.48, c, 0.13, r() * pi, r() * 0.22);
        if (Math.abs(b - 160) < 0.85) continue;
        if (r() < 0.55) boulder(a - side * 0.18, y, b, 0.26, 0.22, 0.23, "#65604b", 0, r());
        // The upper fringe hangs over the lip. The second row meets the
        // lower meadow behind it, leaving clefts of exposed bedrock.
        const h = 0.19 + r() * 0.18;
        const hue = choose([palette.grass, palette.grass, winter ? "#e7e2c4" : "#d6b959"]);
        tuft(a + 0.23 * side, top + 0.054, b, 0.46, h, 1, hue);
        if (j !== 1) {
          tuft(
            a + 0.046 * side,
            top + 0.124,
            b + 0.022,
            0.44,
            h * 0.81,
            1,
            tint.set(palette.grass).multiplyScalar(1.78)
          );
          tuft(a + 0.32 * side, h * 0.34, b - 0.037, 0.37, h * 0.72, 1, palette.grass);
        }
        if (!winter && j === -1) florets(a + 0.13 * side, top + 0.142, b, 0.32, 0.27, 1, ivory, -0.28, -0.3);
      }
    }
    if (z === 156) {
      for (let i = -3; i <= 3; i++) {
        boulder(
          32 + i * 0.36,
          0.07,
          155.53,
          0.78,
          0.9 + r() * 0.69,
          0.68,
          choose([stone, "#756251", "#ad987b"]),
          0,
          r()
        );
      }
    }
  }

  function bridge(x, z, kind) {
    for (let j = -3; j <= 3; j++)
      box(x + j * 0.145, 0.091 + 0.047 * Math.cos(j * 0.5), z, 0.136, 0.09, 0.88, j % 2 ? timber : honey);
    if (kind === "木桥")
      for (const j of [-1, 1]) {
        for (const i of [-1, 1]) box(x + j * 0.42, 0.23, z + i * 0.41, 0.084, 0.62, 0.084, bark);
        box(x, 0.47, z + j * 0.41, 1.02, 0.065, 0.079, timber);
      }
  }
  function boat(x, z, signal) {
    for (let i = -4; i <= 4; i++) {
      box(x + 0.201 * i, -0.059 + i * i * 0.006, z, 0.21, 0.45, 0.72 - i * i * 0.032, i % 2 ? timber : bark);
      box(x + 0.201 * i, 0.17 + i * i * 0.006, z, 0.21, 0.052, 0.75 - i * i * 0.032, honey);
    }
    box(x - 0.21, 0.39, z, 0.72, 0.43, 0.53, "#da9654");
    for (let i = -1; i <= 1; i++) box(x - 0.21 + i * 0.21, 0.42, z + 0.27, 0.165, 0.21, 0.04, "#284452");
    box(x - 0.21, 0.64, z, 0.88, 0.083, 0.67, ivory);
    box(x + 0.38, 0.71, z, 0.051, 1.14, 0.051, bark);
    box(x + 0.59, 1.14, z, 0.4, 0.21, 0.04, red);
    if (signal) shine(x - 0.57, 0.52, z + 0.32, 1.1);
  }
  function flower(x, z, c) {
    box(x, 0.128, z, 0.026, 0.25, 0.026, "#456125");
    rock(x, 0.239, z, 0.132, 0.137, 0.13, c);
    rock(x + 0.05, 0.254, z + 0.038, 0.059, 0.063, 0.057, "#ffca45");
  }
  function landmark(id, x, z, w, f, effects) {
    if (id === "home") {
      // Leave the anchor tile itself as a front doorstep so A can stand in
      // front of the door instead of clipping into the wall.
      house(x, z - 1.3, w.lamp === "home" || w.flower, false);
      effects.smoke = [x + 0.79, 2.57, z - 1.54];
      if (w.flower) flower(x - 0.59, z + 0.41, "#ffb737");
    } else if (id === "garden") house(x, z - 1.28, false, true, w.crop);
    else if (id === "grove") tree(x, z - 0.55, 3.6, true);
    else if (id === "nest") {
      tree(x, z - 0.5, 2.83, false);
      drum(x, 1.04, z + 0.15, 0.54, 0.18, 0.51, timber);
      rock(x, 1.21, z + 0.18, 0.36, 0.31, 0.28, honey);
      box(x + 0.065, 1.23, z + 0.303, 0.046, w.awake ? 0.07 : 0.024, 0.025, bark);
      if (w.curtain) box(x, 1.2, z + 0.35, 0.57, 0.33, 0.045, "#cca761");
    } else if (id === "pool" || id === "rock") {
      if (id === "pool") {
        drum(x, 0.025, z, 1.19, 0.06, 1.06, "#4c9597");
        for (let j = 0; j < 6; j++)
          gem(x + (r() - 0.5) * 0.63, 0.056, z + (r() - 0.5) * 0.55, 0.06 + r() * 0.14, 0.005, 0.021, "#a7dfce");
        for (let j = 0; j < 15; j++) {
          const s = Math.sin(j * 4.7 + 0.7),
            t = Math.cos(j * 2.68);
          boulder(
            x + (0.59 + 0.03 * t) * Math.sin(j * 0.42),
            0.043 + 0.017 * t,
            z + (0.52 + 0.021 * s) * Math.cos(j * 0.42),
            0.298 + 0.06 * s,
            0.181 + 0.069 * t,
            0.258 - 0.041 * s,
            choose([stone, "#c6ae87", "#968970"]),
            0.12 * t,
            j * 0.87,
            0.17 * s
          );
          if (j % 3 === 0)
            tuft(x + 0.73 * Math.sin(j * 0.42), 0.077, z + 0.66 * Math.cos(j * 0.42), 0.29, 0.18, 1, palette.grass);
        }
      } else boulder(x, 0.11, z, 0.94, 0.6, 0.83, stone);
      if ((id === "pool" && !w.signal) || w.mirror === id) {
        const y = id === "pool" ? 0.27 : 0.57;
        gem(x, y, z, 0.34, 0.061, 0.05, "#fffeda");
        gem(x, y, z, 0.055, 0.4, 0.06, "#fffeda");
        shine(x, y, z, 0.97);
        if (id === "rock") gem(x + 2, y + 0.13, z + 0.24, 4, 0.033, 0.02, ivory, 0, -0.12, 0.06);
      }
      if (w.lighthouse && id === "rock") {
        for (let i = 0; i < 6; i++)
          drum(x, 0.27 + i * 0.36, z, 1.08 - i * 0.086, 0.36, 1.08 - i * 0.086, i === 3 ? red : ivory);
        drum(x, 2.3, z, 1, 0.14, 1, bark);
        gem(x, 2.61, z, 0.48, 0.59, 0.48, "#ffe181");
        cone(x, 3.08, z, 1.05, 0.44, 1.05, red);
        shine(x, 2.65, z + 0.3, 1.95);
        effects.beacon = [x, 2.57, z];
      }
    } else if (id === "bell") {
      const bz = z - 0.55;
      for (const s of [-1, 1]) box(x + s * 0.46, 0.69, bz, 0.14, 1.38, 0.14, timber);
      box(x, 1.38, bz, 1.25, 0.15, 0.21, bark);
      drum(x, 0.96, bz, 0.48, 0.69, 0.48, "#cd802a");
      drum(x, 0.65, bz, 0.65, 0.1, 0.65, "#efb23d");
      rock(x, 0.52, bz, 0.2, 0.21, 0.2, bark);
    } else if (id === "dock") {
      for (let j = 0; j < 11; j++) box(x, 0.076, z + j * 0.19, 1.17, 0.15, 0.183, j % 2 ? timber : "#af7243");
      for (const j of [-1, 1]) for (const i of [0, 1.8]) drum(x + j * 0.55, 0.09, z + i, 0.15, 0.75, 0.15, bark);
      if (w.lamp === "dock") lamp(x - 0.5, z);
      boat(x - 1.9, z + 1.76, w.signal);
      effects.boat = [x - 2.5, 0.54, z + 2.08];
    } else if (id === "mail" && w.signal) {
      box(x, 0.43, z, 0.11, 0.86, 0.11, bark);
      box(x, 0.94, z, 0.58, 0.41, 0.39, red);
      box(x, 0.96, z + 0.199, 0.36, 0.066, 0.026, ivory);
    } else if (id === "pier" && f.guest) {
      drum(x, 0.35, z, 0.36, 0.59, 0.36, red);
      rock(x, 0.78, z, 0.5, 0.48, 0.48, ivory);
    }
  }
  function pieces(x, z, prop, item, wet, linked) {
    switch (prop) {
      case "水渠":
      case "陶管":
        for (const j of [-1, 1]) box(x + j * 0.22, 0.04, z, 0.087, 0.117, 1, prop === "陶管" ? red : timber);
        box(x, 0.047, z, 0.36, 0.062, 1, wet ? "#45adbb" : "#946237");
        if (wet)
          for (let i = 0; i < 4; i++) gem(x + r() * 0.22 - 0.11, 0.081, z + r() - 0.5, 0.1, 0.01, 0.048, "#94d7cf");
        break;
      case "栈道":
      case "木桥":
        bridge(x, z, prop);
        break;
      case "垫石":
        for (const j of [-1, 0, 1]) rock(x + j * 0.325, -0.013, z, 0.42, 0.38, 0.49, stone);
        break;
      case "风铃":
        box(x, 0.67, z, 0.07, 1.34, 0.08, timber);
        box(x + 0.22, 1.3, z, 0.56, 0.06, 0.08, bark);
        for (let i = 1; i < 4; i++) drum(x + i * 0.13, 1.14, z, 0.056, 0.21 + i * 0.1, 0.056, honey);
        break;
      case "路灯":
        lamp(x, z);
        if (linked) shine(x, 0.15, z, 1.68);
        break;
      case "营地":
        cone(x, 0.48, z, 1.36, 1.2, 1.36, red);
        box(x, 0.23, z + 0.39, 0.31, 0.46, 0.24, bark);
        break;
      case "叶船":
        rock(x, 0.012, z, 0.64, 0.14, 0.35, "#6aa943");
        box(x, 0.176, z, 0.17, 0.35, 0.04, ivory);
        break;
      case "种花":
        for (let i = -1; i < 2; i++) flower(x + 0.21 * i, z, "#ff7884");
        break;
      case "菌床":
        for (let i = -1; i < 2; i++) pieces(x + 0.23 * i, z, "", "蘑菇");
        break;
    }
    if (!item) return;
    shadow(x, z, 0.61, 0.37);
    if (item === "漂木") {
      const angle = r() * 2 - 0.6;
      box(x, 0.084, z, 0.52, 0.112, 0.122, timber, 0, angle);
      box(x, 0.14, z, 0.43, 0.023, 0.071, honey, 0, angle);
      box(x + 0.046, 0.13, z, 0.26, 0.063, 0.066, timber, 0, angle + 0.72);
    } else if (item === "藤蔓" || item === "芦苇") {
      tuft(x, 0.23, z, 0.56, 0.46, 1, "#77982b");
      for (let i = -1; i <= 1; i++)
        box(x + i * 0.086, 0.42, z, 0.056, 0.185, 0.051, item === "芦苇" ? honey : "#63841a");
    } else if (item === "蘑菇") {
      drum(x, 0.12, z, 0.082, 0.24, 0.082, ivory);
      rock(x, 0.249, z, 0.31, 0.21, 0.29, red);
    } else if (item === "野花") flower(x, z, "#ff7e79");
    else {
      const c = {
        卵石: stone,
        贝壳: ivory,
        蜂蜡: "#f9ad32",
        树叶: "#639427",
        黏土: red,
        海玻璃: "#6eced2",
        石英砂: "#cebca8",
      };
      rock(x, 0.11, z, 0.33, 0.26, 0.25, c[item] || "#74dce6");
      gem(x, 0.217, z, 0.083, 0.03, 0.07, ivory);
    }
  }

  // Discovery names can gain a player-selected prefix. Keep the same model
  // when a place is renamed, and reveal no details behind an unexplored sign.
  function site(name, x, z, effects) {
    if (name.endsWith("巨松")) tree(x, z, 4.1, true);
    else if (name.endsWith("风车丘")) {
      drum(x, 0.81, z, 0.92, 1.62, 0.92, ivory);
      cone(x, 1.91, z, 1.21, 0.62, 1.21, red);
      box(x, 0.33, z + 0.42, 0.32, 0.66, 0.09, timber);
      effects.mills.push([x, z]);
    } else if (/双子松|云松坪|雾林$/.test(name)) {
      tree(x - 0.54, z - 0.24, 2.74, true);
      tree(x + 0.62, z, 2.22, !name.endsWith("雾林"));
    } else if (name.endsWith("蜂场")) {
      for (const dx of [-0.4, 0.4]) {
        box(x + dx, 0.18, z, 0.62, 0.31, 0.51, bark);
        for (let j = 0; j < 4; j++) box(x + dx, 0.39 + 0.13 * j, z, 0.54, 0.112, 0.46, j % 2 ? honey : ivory);
        box(x + dx, 0.87, z, 0.66, 0.077, 0.62, timber);
        box(x + dx, 0.52, z + 0.24, 0.14, 0.046, 0.036, bark);
      }
    } else if (name.endsWith("蘑菇圈")) {
      for (let j = 0; j < 10; j++) pieces(x + 0.76 * Math.cos(j * 0.628), z + 0.76 * Math.sin(j * 0.628), "", "蘑菇");
    } else if (name.endsWith("老船坞")) {
      fence(x - 1, z - 0.41, 3);
      bridge(x, z, "栈道");
      barrel(x - 0.84, z);
    } else if (name.endsWith("守塔人日志")) {
      barrel(x, z);
      box(x, 0.527, z, 0.45, 0.085, 0.32, red, 0, 0.31);
      box(x, 0.585, z, 0.38, 0.045, 0.27, ivory, 0, 0.31);
      lamp(x - 0.52, z - 0.18);
    } else if (/拱门|石洞|水晶洞$/.test(name)) {
      for (let j = 0; j <= 8; j++) {
        const u = (j * Math.PI) / 8;
        box(
          x + 0.82 * Math.cos(u),
          0.12 + 1.32 * Math.sin(u),
          z,
          0.43,
          0.59,
          0.71,
          choose([stone, "#776050", "#b69576"]),
          0,
          0,
          u
        );
      }
      if (name.endsWith("水晶洞")) {
        for (const side of [-1, 1])
          gem(x + side * 0.67, 0.29, z + 0.36, 0.12, 0.54, 0.1, "#83e1f4", 0, 0, side * 0.29);
      }
    } else if (/长风台|石塔遗址$/.test(name)) {
      for (let j = 0; j < 5; j++)
        drum(x, 0.14 + 0.27 * j, z, 1.25 - j * 0.18, 0.254, 1.25 - j * 0.18, j % 2 ? stone : "#b69a71");
      if (name.endsWith("长风台")) {
        box(x, 1.86, z, 0.054, 1.15, 0.054, bark);
        box(x + 0.26, 2.19, z, 0.49, 0.28, 0.05, red);
      }
    } else if (/雪峰|观海崖|红石坡|鹰巢岩|鹿角岩|听风石|星石|回音谷$/.test(name)) {
      const c = name.endsWith("红石坡") ? "#ae5431" : stone;
      for (let j = -1; j <= 1; j++) rock(x + 0.5 * j, 0.39, z - 0.24, 0.92, 2.39 - Math.abs(j), 0.85, c, 0, r());
      if (name.endsWith("雪峰")) cone(x, 1.49, z, 0.92, 0.89, 0.91, "#fcfcff");
      if (name.endsWith("鹰巢岩")) drum(x, 1.48, z - 0.24, 0.61, 0.19, 0.56, bark);
      if (name.endsWith("星石")) shine(x, 1.58, z - 0.18, 1.12);
    } else if (/月牙湖|芦花湾|蛙塘$/.test(name)) {
      for (let j = 0; j < 6; j++) pieces(x + 0.77 * Math.cos(j), z + 0.77 * Math.sin(j), "", "芦苇");
      drum(x, 0.018, z, 1.34, 0.031, 0.84, "#459b9e");
      if (name.endsWith("蛙塘")) {
        rock(x, 0.18, z, 0.47, 0.37, 0.34, "#68aa34");
        for (const side of [-1, 1]) rock(x + side * 0.117, 0.303, z + 0.08, 0.116, 0.13, 0.11, ivory);
      }
    } else if (name.endsWith("白贝滩")) {
      for (let j = 0; j < 6; j++)
        rock(x + 0.6 * Math.cos(j), 0.082, z + 0.58 * Math.sin(j), 0.27, 0.2, 0.17, ivory, 0, j);
    } else if (name.endsWith("小鹿坡")) {
      rock(x, 0.51, z, 0.88, 0.5, 0.41, "#bf7840");
      rock(x + 0.34, 0.84, z, 0.41, 0.43, 0.31, honey);
      for (const i of [-1, 1]) {
        box(x + 0.34 + 0.11 * i, 1.08, z, 0.078, 0.22, 0.071, timber, 0, 0, -i * 0.54);
        for (const j of [-1, 1]) box(x + 0.26 * i, 0.22, z + 0.11 * j, 0.068, 0.45, 0.064, bark);
      }
    } else if (name.endsWith("月光坡")) {
      for (let j = 0; j < 9; j++) flower(x + 0.63 * Math.cos(j * 0.7), z + 0.63 * Math.sin(j * 0.7), ivory);
      shine(x, 0.32, z, 1.22);
    } else {
      box(x, 0.37, z, 0.088, 0.77, 0.09, bark);
      box(x, 0.79, z, 0.73, 0.37, 0.093, name === "轮廓" ? honey : ivory);
      box(x, 0.79, z + 0.059, 0.37, 0.041, 0.02, timber);
    }
  }

  function update(state, atlas, colors) {
    const f = state.field,
      w = state.world;
    const effects = { butterflies: [], falls: [], mills: [], water: false };
    const home = [f.anchors.home % f.size, Math.floor(f.anchors.home / f.size)];
    const anchors = new Map(Object.entries(f.anchors).map(([id, p]) => [p, id]));
    const wet = (k) => ["sea", "water", "pool", "spring", "falls"].includes(k) || (k === "shoal" && f.high);
    winter = f.season === "冬";
    frost.value = Number(winter);
    palette = colors;
    for (const get of pool) get().count = 0;
    if (f.tiles.some(([p]) => p === f.anchors.path)) {
      r = random(152);
      stoneRoad();
    }
    for (const [p, icon, prop, item, growth, flow, linked] of f.tiles) {
      const x = p % f.size,
        z = Math.floor(p / f.size),
        id = anchors.get(p),
        k = atlas.get(p);
      if (icon === "暗") continue;
      r = random(Math.imul(p, 781943));
      if (z >= 156 && z <= 165 && x === 32) creekBank(z);
      if (z >= 155 && z <= 165 && x > 25 && x <= 40) villageEdges(x, z);
      const ford = inCreek(x, z);
      if (ford || (z === 160 && Math.abs(x - 32) < 2.3)) {
        effects.water = true;
        if (!wet(k) && z !== 160) {
          // Walkable shallows: only the tidal gap itself has no slab.
          const raised = item || prop;
          boulder(
            x,
            raised ? -0.125 : -0.247,
            z,
            0.43 + r() * 0.21,
            raised ? 0.37 : 0.156,
            0.47 + r() * 0.09,
            choose(["#726756", "#918670", "#726554"]),
            0,
            r()
          );
          boulder(x + 0.17, -0.254, z + 0.18, 0.235, 0.116, 0.21, "#675e50");
        }
      } else if (wet(k)) {
        effects.water = true;
        for (const [dx, dz] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ]) {
          const neighbor = atlas.get(p + dx + dz * f.size);
          if (!neighbor || wet(neighbor) || inCreek(x + dx, z + dz)) continue;
          for (let j = -1; j < 2; j++) {
            // Vary the shoreline independently of the grid. Recess the
            // tallest blocks to leave the stream visible between the banks.
            const sand = neighbor === "sand";
            const h = sand ? 0.51 : 0.44 + r() * 0.31;
            const inset = 0.49 + (h - 0.44) * 0.37;
            const a = x + dx * inset + dz * j * 0.32,
              b = z + dz * inset + dx * j * 0.32;
            const bend = Math.sin(a * 19 + b * 13);
            boulder(
              a,
              -0.19,
              b,
              0.41 + r() * 0.15,
              h,
              0.43 + r() * 0.12,
              choose([stone, "#af946f", "#77624f", "#8c8372"]),
              0.16 * bend,
              r() * pi,
              -0.17 * bend
            );
            if (!sand && neighbor !== "rock" && neighbor !== "cave") {
              const top = h * 0.438 - 0.19;
              const grass = winter || neighbor === "snow" ? "#e1e2ce" : palette.grass;
              tuft(
                a + dx * 0.11,
                top + 0.077,
                b + dz * 0.11,
                0.45,
                0.23 + 0.061 * bend,
                1,
                tint.set(grass).multiplyScalar(1.63)
              );
              if (bend > -0.32) tuft(a, 0.075 + top, b, 0.27, 0.19, 1, grass);
            }
          }
        }
        if (k === "falls") {
          for (const side of [-1, 1]) {
            for (let i = 0; i < 4; i++) {
              const h = 1.04 + r() * 0.52 - i * 0.136;
              const a = x + side * (0.8 + 0.32 * i),
                b = z - 0.53 + i * 0.18;
              boulder(a, 0.26, b, 0.85, h + 0.58, 0.91, choose([stone, "#746352", "#938573"]), 0.24, r());
              boulder(a, 0.21, b + 0.28, 0.72, h * 0.7, 0.86, "#6d6156", 0, r());
              tuft(a, h * 0.47 + 0.49, b, 0.76, 0.34, 1, palette.grass, 0, -0.27);
            }
          }
          boulder(x, 0.21, z - 0.64, 2.17, 1.66, 0.75, "#716658");
          boulder(x - 0.203, 0.709, z - 0.226, 0.336, 0.737, 0.567, "#8b7358", 0.19, 0.32);
          effects.falls.push([x, z]);
        }
        if (k === "spring")
          for (let i = 0; i < 6; i++) gem(x + r() - 0.5, -0.075, z + r() - 0.5, 0.17, 0.03, 0.06, "#a5fbea");
      } else {
        const grassland = ["meadow", "forest", "bank", "flowers", "marsh"].includes(k);
        if (!prop && !item && !id && !icon) meadow(x, z, p, home, grassland);
        if (grassland || growth) {
          for (let j = 0; j < 11; j++) {
            const a = x + r() - 0.5,
              b = z + r() - 0.5,
              h = 0.071 + r() * 0.157;
            const trail =
              (Math.abs(b - 160) < 0.52 && a > 27 && a < 37) || (Math.abs(a - 30) < 0.52 && b > 156 && b < 162);
            if (trail) continue;
            tuft(
              a,
              h * 0.45,
              b,
              0.17 + r() * 0.23,
              h,
              1,
              choose([palette.grass, palette.flowers, winter ? "#fafaf8" : "#d1c958"]),
              0,
              -0.3
            );
            if (k === "flowers" || growth === 2 ? j % 2 === 0 : r() < 0.025)
              flower(a, b, choose([ivory, "#ffbd33", "#ff9276"]));
          }
          if (((k === "flowers" && p % 2 === 0) || (growth === 2 && p % 3 === 0)) && f.phase !== "夜晚")
            effects.butterflies.push([x, z]);
        }
        if (!id && !icon && !prop && !item && !growth) {
          if (k === "meadow" && p % 13 === 1) {
            for (let i = 0; i < 4; i++)
              leaf(
                x + r() * 0.5 - 0.25,
                0.16 + r() * 0.17,
                z + r() * 0.41,
                0.55,
                0.49,
                1,
                i === 1 ? palette.leaves : palette.wood,
                -0.34,
                0.32
              );
          }
          // Leave the taught waterway and the overlook above the falls readable.
          const nearChannel = x >= 33 && x <= 35 && z >= 130 && z <= 140;
          if (
            !nearChannel &&
            (z < 155 || z > 162 || x < 26 || x > 37) &&
            ((k === "forest" && r() < 0.43) || (k === "meadow" && r() < 0.083 && (z < 158 || z > 162 || x < 26)))
          )
            tree(x + r() * 0.35, z, 1.8 + r() * 1.35, r() < 0.41);
          if (["rock", "snow", "cave"].includes(k) && r() < 0.35)
            boulder(x, 0.13, z, 0.86, 0.5 + r() * 0.58, 0.78, k === "snow" ? "#ececeb" : stone, 0, r());
        }
        if (k === "sand" && atlas.get(p + f.size) === "sea" && r() < 0.37) {
          for (let i = 0; i < 5; i++)
            tuft(
              x + r() * 0.46 - 0.23,
              0.18,
              z + r() * 0.22,
              0.41,
              0.24 + r() * 0.38,
              1,
              choose(["#c89b4b", "#9c993d", "#e3c161"]),
              0,
              0.29
            );
        }
        if (k === "sand" && atlas.get(p - f.size) === "meadow") {
          for (let i = 0; i < 10; i++)
            tuft(
              x + r() - 0.5,
              0.11,
              z + r() * 0.44 - 0.49,
              0.31,
              0.17 + r() * 0.22,
              1,
              choose(["#bbaf4b", "#a8a948", "#cec36e"]),
              0,
              0.29
            );
        }
        if (k === "sand" || k === "path" || k === "dry" || k === "bank") {
          for (let i = 0; i < 4; i++)
            rock(
              x + r() - 0.5,
              0.013,
              z + r() - 0.5,
              0.06 + r() * 0.116,
              0.046,
              0.086,
              choose(["#b68551", "#efe0ae", "#c79361"])
            );
        }
        if (k === "marsh") drum(x, 0.01, z, 0.67, 0.026, 0.43, "#427c6e");
      }
      if (id) landmark(id, x, z, w, f, effects);
      if (icon && !["spring", "falls", "dry"].includes(k)) site(icon, x, z, effects);
      if (prop || item) {
        propHeight = roadHeight(x, z);
        pieces(x, z, prop, item, flow, linked);
        propHeight = 0;
      }
    }
    effects.butterflies.sort(([a, b], [c, d]) => {
      const x = f.pos % f.size,
        z = Math.floor(f.pos / f.size);
      return Math.abs(a - x) + Math.abs(b - z) - Math.abs(c - x) - Math.abs(d - z);
    });
    effects.butterflies.splice(24);
    for (const get of pool) {
      const mesh = get();
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    return effects;
  }
  return update;
}
