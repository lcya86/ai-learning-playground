import * as T from "./three.module.min.js";
import { village, haloTexture } from "./island-models.js";
import {
  painted,
  random,
  terrainLayer,
  waterLayer,
  lens,
  roadHeight,
  waterLevel,
  cascade,
  inCreek,
} from "./island-effects.js";

const times = {
  // sky fill, sun tint, sun strength, fog, lake brightness, shaft strength
  清晨: [0xfff9ef, 0xffe6bc, 2.47, 0xbfb594, 1, 0.89],
  午后: [0xfffbef, 0xffefc5, 2.42, 0xc7c1a4, 1.14, 0.56],
  黄昏: [0xffc3b3, 0xff9046, 2.36, 0xe88e63, 0.66, 0.97],
  夜晚: [0x97b9f7, 0x8caaff, 1.03, 0x2c415f, 0.23, 0],
};

// Fine painted material maps and a small articulated 3D traveller. The old
// billboard sprite is gone: A now casts a real silhouette, turns toward the
// path, and is depth-tested against every tree, roof and bank in the scene.
function softMap(size, paint) {
  const map = painted(size, paint);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  return map;
}
function weaveMap(base, shade, light, seed, kind = "cloth") {
  return softMap(256, (g) => {
    const r = random(seed);
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4200; i++) {
      g.globalAlpha = 0.06 + r() * 0.2;
      g.fillStyle = i % 2 ? shade : light;
      const w = kind === "leather" ? 1 + r() * 4 : 1 + r() * 2;
      g.fillRect(Math.floor(r() * 256), Math.floor(r() * 256), w, 1 + r() * (kind === "leather" ? 3 : 2));
    }
    g.globalAlpha = 0.16;
    g.strokeStyle = shade;
    g.lineWidth = 1;
    const step = kind === "knit" ? 4 : kind === "leather" ? 17 : 6;
    for (let y = 0; y < 256; y += step) {
      g.beginPath();
      g.moveTo(0, y + 0.5);
      g.lineTo(256, y + 0.5);
      g.stroke();
      if (kind === "leather") {
        g.globalAlpha = 0.08;
        g.beginPath();
        g.moveTo(0, y + step * 0.5 + 0.5);
        g.lineTo(256, y + step * 0.5 + 0.5);
        g.stroke();
        g.globalAlpha = 0.16;
      }
    }
    if (kind === "knit") {
      for (let x = 0; x < 256; x += 4) {
        g.globalAlpha = 0.1;
        g.beginPath();
        g.moveTo(x + 0.5, 0);
        g.lineTo(x + 0.5, 256);
        g.stroke();
      }
    } else if (kind === "plaid") {
      g.globalAlpha = 0.13;
      g.fillStyle = light;
      for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 9, 256);
      g.globalAlpha = 0.11;
      g.fillStyle = shade;
      for (let y = 0; y < 256; y += 32) g.fillRect(0, y, 256, 7);
    }
    g.globalAlpha = 1;
  });
}
function hatSideMap() {
  return softMap(512, (g) => {
    g.fillStyle = "#dba04f";
    g.fillRect(0, 0, 512, 512);
    const r = random(9402);
    for (let y = 0; y < 512; y += 16) {
      g.globalAlpha = 0.52;
      g.fillStyle = (y / 16) % 2 ? "#f1b968" : "#c9863c";
      g.fillRect(0, y, 512, 7);
      g.globalAlpha = 0.28;
      g.fillStyle = "#8f5625";
      g.fillRect(0, y + 12, 512, 3);
      g.globalAlpha = 0.43;
      for (let x = ((y / 16) % 2) * 14; x < 512; x += 28) {
        g.fillStyle = r() > 0.5 ? "#f9d38a" : "#b37431";
        g.fillRect(x + r() * 5 - 2, y + 2, 2 + r() * 3, 9 + r() * 4);
      }
    }
    g.globalAlpha = 0.24;
    for (let i = 0; i < 1700; i++) {
      g.fillStyle = i % 2 ? "#fff1bd" : "#7d4b22";
      g.fillRect(r() * 512, r() * 512, 1 + r() * 4, 1 + r() * 2);
    }
    g.globalAlpha = 1;
  });
}
function hatTopMap() {
  return softMap(512, (g) => {
    g.fillStyle = "#d59546";
    g.fillRect(0, 0, 512, 512);
    const r = random(7402);
    const cx = 256,
      cy = 256;
    for (let rad = 4; rad < 252; rad += 7) {
      g.globalAlpha = 0.5;
      g.strokeStyle = (rad / 7) % 2 ? "#f0ba69" : "#b87935";
      g.lineWidth = 3 + r() * 2;
      g.beginPath();
      g.arc(cx, cy, rad, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 0.28;
      g.strokeStyle = "#825020";
      g.lineWidth = 1.3;
      g.beginPath();
      g.arc(cx, cy, rad + 3.5, 0, Math.PI * 2);
      g.stroke();
    }
    g.globalAlpha = 0.27;
    for (let i = 0; i < 210; i++) {
      const a = r() * Math.PI * 2;
      const r0 = 8 + r() * 226;
      g.strokeStyle = i % 2 ? "#ffe1a3" : "#89521f";
      g.lineWidth = 1.2 + r() * 1.2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      g.lineTo(cx + Math.cos(a) * (r0 + 16 + r() * 34), cy + Math.sin(a) * (r0 + 16 + r() * 34));
      g.stroke();
    }
    g.globalAlpha = 1;
    const grad = g.createRadialGradient(196, 188, 8, 256, 256, 256);
    grad.addColorStop(0, "rgba(255,241,188,.34)");
    grad.addColorStop(0.62, "rgba(255,241,188,0)");
    grad.addColorStop(1, "rgba(76,40,16,.34)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 512);
  });
}
function paintPortrait(canvas) {
  canvas.width = canvas.height = 512;
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, 512, 512);
  const oval = (x, y, rx, ry, fill, rot = 0) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  };
  // Coat shoulders and cream shirt front.
  oval(256, 506, 198, 150, "#dd8438");
  g.fillStyle = "#f0a354";
  g.beginPath();
  g.ellipse(226, 492, 98, 128, -0.15, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#b6642c";
  g.beginPath();
  g.moveTo(350, 378);
  g.quadraticCurveTo(432, 440, 444, 512);
  g.lineTo(342, 512);
  g.closePath();
  g.fill();
  g.fillStyle = "#f5e0b4";
  g.beginPath();
  g.moveTo(212, 392);
  g.quadraticCurveTo(256, 428, 300, 392);
  g.lineTo(322, 512);
  g.lineTo(190, 512);
  g.closePath();
  g.fill();
  g.fillStyle = "#e7c896";
  g.fillRect(252, 444, 8, 68);
  for (const y of [452, 478]) oval(256, y, 8, 8, "#8b5a2c");
  // Neck and scarf.
  g.fillStyle = "#e7a16f";
  g.beginPath();
  g.moveTo(222, 326);
  g.lineTo(290, 326);
  g.lineTo(286, 410);
  g.lineTo(226, 410);
  g.closePath();
  g.fill();
  const scarfGrad = g.createLinearGradient(150, 370, 360, 450);
  scarfGrad.addColorStop(0, "#e45232");
  scarfGrad.addColorStop(0.5, "#c93b20");
  scarfGrad.addColorStop(1, "#9f2c17");
  g.fillStyle = scarfGrad;
  g.beginPath();
  g.ellipse(256, 400, 126, 47, -0.04, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#dc4729";
  g.beginPath();
  g.ellipse(224, 386, 82, 23, -0.18, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#8f2714";
  g.globalAlpha = 0.32;
  g.lineWidth = 3;
  for (let x = 154; x < 360; x += 11) {
    g.beginPath();
    g.moveTo(x, 368 + Math.sin(x * 0.08) * 5);
    g.quadraticCurveTo(x + 4, 402, x - 2, 438);
    g.stroke();
  }
  g.globalAlpha = 1;
  // Scarf tail over the left shoulder.
  g.save();
  g.translate(172, 398);
  g.rotate(-0.2);
  g.fillStyle = "#b5321b";
  g.beginPath();
  g.moveTo(-24, 0);
  g.quadraticCurveTo(-38, 56, -24, 112);
  g.lineTo(14, 104);
  g.quadraticCurveTo(16, 46, 22, 2);
  g.closePath();
  g.fill();
  g.fillStyle = "#e35a35";
  g.beginPath();
  g.moveTo(-18, 4);
  g.quadraticCurveTo(-24, 50, -16, 92);
  g.lineTo(-6, 90);
  g.quadraticCurveTo(-10, 46, -6, 4);
  g.closePath();
  g.fill();
  g.fillStyle = "#f1cd8a";
  for (let i = 0; i < 4; i++) g.fillRect(-20 + i * 8, 98, 4, 20);
  g.restore();
  // Back hair frames the head.
  oval(256, 224, 114, 112, "#4f2c1c");
  oval(160, 258, 28, 46, "#5e3522", 0.14);
  oval(352, 258, 28, 46, "#5e3522", -0.14);
  // Ears and face.
  oval(150, 256, 24, 30, "#f3b47e", -0.08);
  oval(362, 256, 24, 30, "#f3b47e", 0.08);
  oval(150, 258, 12, 17, "#d98b64", -0.08);
  oval(362, 258, 12, 17, "#d98b64", 0.08);
  const faceGrad = g.createRadialGradient(214, 208, 18, 256, 256, 140);
  faceGrad.addColorStop(0, "#ffe0af");
  faceGrad.addColorStop(0.55, "#ffc88f");
  faceGrad.addColorStop(1, "#eaa06f");
  g.fillStyle = faceGrad;
  g.beginPath();
  g.ellipse(256, 246, 102, 108, 0, 0, Math.PI * 2);
  g.fill();
  // Soft shadow from the hat brim on the upper forehead.
  g.globalAlpha = 0.17;
  g.fillStyle = "#814320";
  g.beginPath();
  g.ellipse(258, 168, 100, 34, 0, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  // Blush.
  g.globalAlpha = 0.48;
  oval(186, 288, 24, 13, "#f28f72");
  oval(326, 288, 24, 13, "#f28f72");
  g.globalAlpha = 1;
  // Eyes with amber lower iris and twin highlights.
  for (const x of [216, 296]) {
    oval(x, 252, 14, 19, "#2b1a16");
    oval(x, 258, 9, 11, "#83512c");
    oval(x, 256, 7, 11, "#231512");
    oval(x - 5, 244, 4.5, 5, "#fff9e7");
    oval(x + 5, 260, 2.4, 2.8, "#fff1d2");
    g.strokeStyle = "#3a211b";
    g.lineWidth = 4;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x - 15, 234);
    g.quadraticCurveTo(x, 227, x + 14, 234);
    g.stroke();
  }
  // Nose, smile and brows.
  g.strokeStyle = "#d38660";
  g.lineWidth = 4;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(252, 282);
  g.quadraticCurveTo(260, 288, 252, 292);
  g.stroke();
  g.strokeStyle = "#964333";
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(236, 307);
  g.quadraticCurveTo(256, 326, 278, 307);
  g.stroke();
  g.strokeStyle = "#e6a175";
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(244, 317);
  g.quadraticCurveTo(256, 324, 270, 317);
  g.stroke();
  g.strokeStyle = "#5a3320";
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(196, 222);
  g.quadraticCurveTo(212, 213, 230, 220);
  g.moveTo(282, 220);
  g.quadraticCurveTo(300, 213, 316, 222);
  g.stroke();
  // Hair fringe under the hat.
  const locks = [
    [166, 196, 34, 58, 0.35],
    [210, 178, 35, 48, 0.12],
    [256, 172, 33, 43, 0],
    [302, 178, 35, 48, -0.12],
    [346, 196, 34, 58, -0.35],
  ];
  for (const [x, y, rx, ry, rot] of locks) {
    oval(x, y, rx, ry, "#6a3a23", rot);
    oval(x - 4, y - 8, rx * 0.55, ry * 0.42, "#8f532f", rot);
  }
  // Straw hat: brim, crown, band and a cream patch.
  g.save();
  g.translate(256, 148);
  g.rotate(-0.045);
  g.fillStyle = "#8c5527";
  g.beginPath();
  g.ellipse(0, 16, 186, 44, 0, 0, Math.PI * 2);
  g.fill();
  const brim = g.createLinearGradient(-180, -30, 180, 42);
  brim.addColorStop(0, "#f4bd6b");
  brim.addColorStop(0.55, "#df9c49");
  brim.addColorStop(1, "#b97732");
  g.fillStyle = brim;
  g.beginPath();
  g.ellipse(0, 4, 186, 44, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#aa6a2d";
  g.globalAlpha = 0.36;
  g.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.ellipse(0, 4, 174 - i * 23, 40 - i * 5, 0, 0, Math.PI * 2);
    g.stroke();
  }
  g.globalAlpha = 0.34;
  for (let i = 0; i < 92; i++) {
    const a = (i / 92) * Math.PI * 2;
    g.strokeStyle = i % 2 ? "#ffe3a3" : "#8f5624";
    g.beginPath();
    g.moveTo(Math.cos(a) * 150, 4 + Math.sin(a) * 36);
    g.lineTo(Math.cos(a) * 182, 4 + Math.sin(a) * 42);
    g.stroke();
  }
  g.globalAlpha = 1;
  const crown = g.createLinearGradient(-95, -90, 92, 8);
  crown.addColorStop(0, "#f6c777");
  crown.addColorStop(0.5, "#e5a24f");
  crown.addColorStop(1, "#c27e37");
  g.fillStyle = crown;
  g.beginPath();
  g.moveTo(-92, 2);
  g.quadraticCurveTo(-88, -74, -66, -88);
  g.quadraticCurveTo(0, -103, 66, -88);
  g.quadraticCurveTo(88, -74, 92, 2);
  g.closePath();
  g.fill();
  g.strokeStyle = "#a96a2f";
  g.globalAlpha = 0.4;
  for (let i = -70; i <= 40; i += 18) {
    g.beginPath();
    g.moveTo(-88 + (i + 70) * 0.2, i);
    g.quadraticCurveTo(0, i - 14, 88 - (i + 70) * 0.2, i);
    g.stroke();
  }
  g.globalAlpha = 1;
  g.fillStyle = "#8b4b28";
  g.beginPath();
  g.moveTo(-92, -6);
  g.quadraticCurveTo(0, 14, 92, -6);
  g.lineTo(91, -28);
  g.quadraticCurveTo(0, -10, -91, -28);
  g.closePath();
  g.fill();
  g.fillStyle = "#d7442b";
  g.fillRect(-10, -25, 26, 10);
  g.save();
  g.translate(-54, -16);
  g.rotate(-0.28);
  g.fillStyle = "#f7e5b9";
  g.fillRect(-24, -15, 48, 30);
  g.strokeStyle = "#b5854a";
  g.lineWidth = 3;
  g.strokeRect(-20, -11, 40, 22);
  g.restore();
  g.restore();
}
function actor(scene) {
  const M = {
    skin: new T.MeshLambertMaterial({ color: 0xffc68e, emissive: 0x241209 }),
    hair: new T.MeshLambertMaterial({ map: weaveMap("#6a3a23", "#3f2115", "#9a5a34", 611, "leather"), emissive: 0x130a06 }),
    coat: new T.MeshLambertMaterial({ map: weaveMap("#e28a3a", "#a95825", "#ffc16e", 612) }),
    cream: new T.MeshLambertMaterial({ map: weaveMap("#f3deb2", "#c6a774", "#fff4d2", 613) }),
    pants: new T.MeshLambertMaterial({ map: weaveMap("#486773", "#2f444d", "#6d8d96", 614) }),
    boot: new T.MeshLambertMaterial({ map: weaveMap("#6d4427", "#3d2415", "#a56e42", 615, "leather") }),
    scarf: new T.MeshLambertMaterial({ map: weaveMap("#cb3a1e", "#8c2412", "#f16a42", 616, "knit"), emissive: 0x180703 }),
    pack: new T.MeshLambertMaterial({ map: weaveMap("#8a5a35", "#57351e", "#bc8755", 617) }),
    hat: new T.MeshLambertMaterial({ map: hatSideMap() }),
    hatTop: new T.MeshLambertMaterial({ map: hatTopMap() }),
    patch: new T.MeshLambertMaterial({ color: 0xf6e2b5 }),
    strap: new T.MeshLambertMaterial({ map: weaveMap("#51331f", "#2e1b11", "#7a5132", 618, "leather") }),
    gold: new T.MeshLambertMaterial({ color: 0xf0bd5e, emissive: 0x2a1c06 }),
    metal: new T.MeshLambertMaterial({ color: 0x4d3b2c }),
    dark: new T.MeshLambertMaterial({ color: 0x2a1a16 }),
    white: new T.MeshBasicMaterial({ color: 0xfff8e4 }),
    mouth: new T.MeshLambertMaterial({ color: 0x8f4334 }),
    blush: new T.MeshLambertMaterial({ color: 0xf49b7e }),
    nose: new T.MeshLambertMaterial({ color: 0xf0a273 }),
    glass: new T.MeshBasicMaterial({ color: 0xffdf80 }),
    mirror: new T.MeshBasicMaterial({ color: 0xa8f6ff }),
    shade: new T.MeshBasicMaterial({ map: haloTexture(), transparent: true, depthWrite: false, color: 0x231121, opacity: 0.85 }),
    glow: new T.SpriteMaterial({
      map: haloTexture(),
      color: 0xffc44f,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: T.AdditiveBlending,
      opacity: 0.82,
    }),
    mirrorGlow: new T.SpriteMaterial({
      map: haloTexture(),
      color: 0x7df2ff,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: T.AdditiveBlending,
      opacity: 0.7,
    }),
  };
  const root = new T.Group(),
    rig = new T.Group();
  root.add(rig);
  scene.add(root);
  function add(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true, receive = true) {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  }
  // Bake direct mesh children into one buffer per material. This keeps A's
  // many small details (fringe, straps, buttons, boot parts) out of the
  // per-frame draw-call budget while animated groups stay separate.
  function mergeDirect(group) {
    group.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(group.matrixWorld).invert();
    const buckets = new Map();
    for (const child of [...group.children]) {
      if (!child.isMesh) continue;
      const key = child.material.uuid + "|" + Number(child.castShadow) + Number(child.receiveShadow);
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { mat: child.material, cast: child.castShadow, receive: child.receiveShadow, parts: [] };
        buckets.set(key, bucket);
      }
      bucket.parts.push({
        geo: child.geometry,
        matrix: new T.Matrix4().multiplyMatrices(inv, child.matrixWorld),
      });
      group.remove(child);
    }
    const v = new T.Vector3(),
      n = new T.Vector3(),
      nm = new T.Matrix3();
    for (const { mat, cast, receive, parts } of buckets.values()) {
      const positions = [],
        normals = [],
        uvs = [];
      for (const { geo, matrix } of parts) {
        const source = geo.index ? geo.toNonIndexed() : geo;
        const pos = source.attributes.position,
          norm = source.attributes.normal,
          uv = source.attributes.uv;
        nm.getNormalMatrix(matrix);
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
          positions.push(v.x, v.y, v.z);
          if (norm) {
            n.fromBufferAttribute(norm, i).applyMatrix3(nm).normalize();
            normals.push(n.x, n.y, n.z);
          }
          if (uv) uvs.push(uv.getX(i), uv.getY(i));
        }
      }
      const merged = new T.BufferGeometry();
      merged.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
      if (normals.length) merged.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
      if (uvs.length) merged.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      const mesh = new T.Mesh(merged, mat);
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      group.add(mesh);
    }
  }
  // Legs and leather boots.
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new T.Group();
    leg.position.set(side * 0.085, 0.35, 0);
    rig.add(leg);
    add(leg, new T.CylinderGeometry(0.065, 0.058, 0.21, 12), M.pants, 0, -0.1, 0);
    add(leg, new T.SphereGeometry(0.068, 12, 8), M.pants, 0, -0.012, 0);
    add(leg, new T.CylinderGeometry(0.07, 0.065, 0.04, 12), M.boot, 0, -0.185, 0);
    add(leg, new T.CylinderGeometry(0.06, 0.066, 0.115, 12), M.boot, 0, -0.245, 0);
    add(leg, new T.BoxGeometry(0.118, 0.092, 0.155), M.boot, 0, -0.288, 0.035);
    add(leg, new T.SphereGeometry(0.059, 12, 8), M.boot, 0, -0.288, 0.1, 0, 0, 0).scale.set(0.96, 0.78, 1);
    add(leg, new T.BoxGeometry(0.13, 0.03, 0.205), M.strap, 0, -0.332, 0.04);
    add(leg, new T.BoxGeometry(0.034, 0.026, 0.012), M.gold, 0, -0.248, 0.108);
    mergeDirect(leg);
    legs.push(leg);
  }
  // Coat, cream shirt panel, buttons and shoulder straps.
  const torso = new T.Group();
  rig.add(torso);
  const coat = add(torso, new T.CylinderGeometry(0.165, 0.205, 0.36, 20, 1), M.coat, 0, 0.54, 0);
  coat.scale.z = 0.72;
  const hem = add(torso, new T.CylinderGeometry(0.211, 0.214, 0.032, 20, 1, true), M.strap, 0, 0.372, 0);
  hem.scale.z = 0.72;
  const shirt = add(torso, new T.CylinderGeometry(0.171, 0.202, 0.27, 14, 1, true, -0.58, 1.16), M.cream, 0, 0.565, 0);
  shirt.scale.z = 0.735;
  for (const y of [0.648, 0.585, 0.522]) add(torso, new T.SphereGeometry(0.013, 8, 6), M.gold, 0, y, 0.136 + (0.648 - y) * 0.03);
  for (const side of [-1, 1]) {
    add(torso, new T.BoxGeometry(0.036, 0.265, 0.016), M.strap, side * 0.105, 0.59, 0.119, 0, side * 0.12, 0);
    add(torso, new T.BoxGeometry(0.082, 0.04, 0.06), M.coat, side * 0.165, 0.455, 0.045, 0, 0, side * 0.12);
    add(torso, new T.SphereGeometry(0.014, 8, 6), M.gold, side * 0.118, 0.675, 0.1);
  }
  mergeDirect(torso);
  // Backpack with a bedroll, leather straps and buckles.
  const pack = new T.Group();
  rig.add(pack);
  add(pack, new T.BoxGeometry(0.25, 0.255, 0.115), M.pack, 0, 0.575, -0.155);
  add(pack, new T.BoxGeometry(0.256, 0.095, 0.127), M.pack, 0, 0.665, -0.15);
  add(pack, new T.CylinderGeometry(0.054, 0.054, 0.285, 12), M.cream, 0, 0.735, -0.155, 0, 0, Math.PI / 2);
  for (const x of [-0.078, 0.078]) {
    add(pack, new T.TorusGeometry(0.057, 0.011, 6, 14), M.strap, x, 0.735, -0.155, 0, Math.PI / 2, 0);
    add(pack, new T.BoxGeometry(0.023, 0.215, 0.016), M.strap, x, 0.575, -0.214);
    add(pack, new T.BoxGeometry(0.034, 0.026, 0.02), M.gold, x, 0.545, -0.216);
  }
  for (const side of [-1, 1]) add(pack, new T.BoxGeometry(0.055, 0.1, 0.06), M.pack, side * 0.145, 0.555, -0.155);
  mergeDirect(pack);
  // Cyan mirror tucked into the pack when A carries it home.
  const mirror = new T.Group();
  mirror.position.set(0.163, 0.61, -0.145);
  rig.add(mirror);
  add(mirror, new T.CylinderGeometry(0.052, 0.052, 0.02, 16), M.mirror, 0, 0, 0, 0, 0, Math.PI / 2, false, false);
  add(mirror, new T.TorusGeometry(0.054, 0.012, 6, 16), M.metal, 0, 0, 0, 0, Math.PI / 2, 0, false, false);
  const mirrorGlow = new T.Sprite(M.mirrorGlow);
  mirrorGlow.scale.set(0.42, 0.42, 1);
  mirror.add(mirrorGlow);
  mirror.visible = false;
  // Arms: coat sleeves, cream cuffs and hands.
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new T.Group();
    arm.position.set(side * 0.19, 0.66, 0);
    arm.rotation.z = side * 0.22;
    rig.add(arm);
    add(arm, new T.SphereGeometry(0.066, 12, 9), M.coat, 0, -0.008, 0);
    add(arm, new T.CylinderGeometry(0.052, 0.061, 0.235, 12), M.coat, 0, -0.12, 0);
    add(arm, new T.CylinderGeometry(0.063, 0.058, 0.04, 12), M.cream, 0, -0.248, 0);
    add(arm, new T.SphereGeometry(0.05, 12, 9), M.skin, 0, -0.3, 0).scale.set(1, 0.96, 0.95);
    mergeDirect(arm);
    arms.push(arm);
  }
  // Hand lantern, hanging from the right hand.
  const lantern = new T.Group();
  lantern.position.set(0, -0.31, 0.015);
  arms[1].add(lantern);
  add(lantern, new T.TorusGeometry(0.032, 0.006, 6, 12), M.metal, 0, -0.014, 0);
  add(lantern, new T.CylinderGeometry(0.036, 0.055, 0.036, 8), M.metal, 0, -0.062, 0);
  add(lantern, new T.CylinderGeometry(0.044, 0.044, 0.088, 10), M.glass, 0, -0.121, 0, 0, 0, 0, false, false);
  for (const y of [-0.076, -0.166]) add(lantern, new T.TorusGeometry(0.047, 0.006, 6, 14), M.metal, 0, y, 0, Math.PI / 2, 0, 0);
  for (const [x, z] of [[-0.038, -0.038], [0.038, -0.038], [-0.038, 0.038], [0.038, 0.038]])
    add(lantern, new T.BoxGeometry(0.009, 0.09, 0.009), M.metal, x, -0.121, z);
  add(lantern, new T.CylinderGeometry(0.053, 0.06, 0.022, 10), M.metal, 0, -0.177, 0);
  const lanternGlow = new T.Sprite(M.glow);
  lanternGlow.scale.set(0.64, 0.64, 1);
  lanternGlow.position.set(0, -0.12, 0);
  lantern.add(lanternGlow);
  mergeDirect(lantern);
  lantern.visible = false;
  // Neck, scarf wrap, twin moving tails and the red knot.
  add(rig, new T.CylinderGeometry(0.068, 0.075, 0.1, 12), M.skin, 0, 0.735, 0);
  const scarfRing = add(rig, new T.TorusGeometry(0.1, 0.05, 10, 26), M.scarf, 0, 0.758, 0, Math.PI / 2, 0, 0);
  scarfRing.scale.set(1.03, 0.86, 0.95);
  add(rig, new T.SphereGeometry(0.045, 12, 8), M.scarf, 0.075, 0.742, 0.103, 0, 0, 0).scale.set(1.1, 0.9, 0.75);
  mergeDirect(rig);
  const tails = new T.Group();
  tails.position.set(-0.03, 0.752, -0.1);
  rig.add(tails);
  const tailGeo = new T.BoxGeometry(0.076, 0.23, 0.022);
  tailGeo.translate(0, -0.115, 0);
  const tailA = add(tails, tailGeo, M.scarf, 0, 0, 0, 0.36, 0, 0.17);
  const tailB = add(tails, tailGeo, M.scarf, -0.05, -0.006, 0.012, 0.5, 0, -0.17);
  tailB.scale.y = 0.82;
  add(tailA, new T.BoxGeometry(0.08, 0.028, 0.025), M.cream, 0, -0.205, 0);
  add(tailB, new T.BoxGeometry(0.08, 0.024, 0.025), M.cream, 0, -0.204, 0);
  // Head, hair, face and expressions.
  const head = new T.Group();
  head.position.set(0, 0.76, 0);
  rig.add(head);
  const skull = add(head, new T.SphereGeometry(1, 30, 22), M.skin, 0, 0.125, 0);
  skull.scale.set(0.172, 0.165, 0.158);
  add(head, new T.SphereGeometry(1, 26, 18), M.hair, 0, 0.135, -0.032).scale.set(0.188, 0.178, 0.168);
  for (const side of [-1, 1]) {
    add(head, new T.SphereGeometry(1, 12, 10), M.skin, side * 0.168, 0.105, 0.006).scale.set(0.032, 0.046, 0.035);
    add(head, new T.SphereGeometry(1, 10, 8), M.hair, side * 0.153, 0.177, 0.036).scale.set(0.04, 0.085, 0.055);
  }
  const fringe = [
    [-0.112, 0.232, 0.114, 0.052, 0.038, 0.044, 0.14],
    [-0.05, 0.24, 0.13, 0.05, 0.036, 0.042, -0.08],
    [0.012, 0.242, 0.137, 0.052, 0.039, 0.046, 0.04],
    [0.074, 0.236, 0.128, 0.05, 0.036, 0.042, -0.1],
    [0.126, 0.226, 0.108, 0.046, 0.035, 0.04, -0.17],
  ];
  for (const [x, y, z, rx, ry, rz, rot] of fringe)
    add(head, new T.SphereGeometry(1, 12, 9), M.hair, x, y, z, 0, 0, rot).scale.set(rx, ry, rz);
  const eyePair = new T.Group(),
    hlPair = new T.Group();
  eyePair.position.set(0, 0.135, 0);
  hlPair.position.set(0, 0.135, 0);
  head.add(eyePair, hlPair);
  for (const side of [-1, 1]) {
    const eye = add(eyePair, new T.SphereGeometry(1, 14, 10), M.dark, side * 0.062, 0, 0.144);
    eye.scale.set(0.028, 0.043, 0.016);
    add(hlPair, new T.SphereGeometry(0.0085, 8, 6), M.white, side * 0.062 - 0.009, 0.013, 0.159, 0, 0, 0, false, false);
    add(head, new T.BoxGeometry(0.05, 0.011, 0.013), M.hair, side * 0.062, 0.2, 0.133, 0, 0, -side * 0.13);
    const cheek = add(head, new T.SphereGeometry(1, 10, 8), M.blush, side * 0.11, 0.09, 0.119, 0, side * 0.55, 0, false, false);
    cheek.scale.set(0.034, 0.02, 0.012);
  }
  add(head, new T.SphereGeometry(1, 10, 8), M.nose, 0, 0.102, 0.158, 0, 0, 0, false, false).scale.set(0.023, 0.019, 0.019);
  const mouth = add(head, new T.TorusGeometry(0.028, 0.0065, 6, 12, Math.PI), M.mouth, 0, 0.069, 0.154, 0, 0, Math.PI, false, false);
  mouth.scale.z = 0.55;
  mergeDirect(head);
  mergeDirect(eyePair);
  mergeDirect(hlPair);
  // Straw hat with woven brim, crown, dark band and a stitched patch.
  const hat = new T.Group();
  hat.position.set(0, 0.292, 0);
  hat.rotation.set(-0.045, 0, -0.065);
  head.add(hat);
  add(hat, new T.CircleGeometry(0.345, 44), M.hatTop, 0, 0.007, 0, -Math.PI / 2);
  add(hat, new T.CircleGeometry(0.345, 44), M.strap, 0, -0.009, 0, Math.PI / 2);
  add(hat, new T.CylinderGeometry(0.351, 0.362, 0.026, 44, 1, true), M.hat, 0, 0, 0);
  add(hat, new T.TorusGeometry(0.357, 0.017, 8, 44), M.hat, 0, 0.001, 0, Math.PI / 2, 0, 0);
  add(hat, new T.CylinderGeometry(0.154, 0.2, 0.145, 30, 1, true), M.hat, 0, 0.083, 0);
  add(hat, new T.CircleGeometry(0.154, 30), M.hatTop, 0, 0.156, 0, -Math.PI / 2);
  add(hat, new T.CylinderGeometry(0.201, 0.207, 0.045, 30, 1, true), M.strap, 0, 0.041, 0);
  add(hat, new T.BoxGeometry(0.078, 0.052, 0.014), M.patch, -0.105, 0.052, 0.172, 0, -0.5, 0);
  add(hat, new T.BoxGeometry(0.052, 0.007, 0.017), M.scarf, -0.106, 0.052, 0.176, 0, -0.5, 0);
  add(hat, new T.SphereGeometry(0.02, 8, 6), M.blush, 0.172, 0.045, 0.105);
  mergeDirect(hat);
  // Warm lantern light stays attached to the traveller.
  const light = new T.PointLight(0xffb450, 0, 4, 1.6);
  light.position.set(0.28, 0.86, 0.08);
  root.add(light);
  // Grounding contact shadow separate from the body so reflections can hide it.
  const shade = new T.Mesh(new T.PlaneGeometry(0.95, 0.56), M.shade);
  shade.rotation.x = -Math.PI / 2;
  scene.add(shade);
  const faceCanvas = document.getElementById("face");
  if (faceCanvas) paintPortrait(faceCanvas);
  let yaw = -0.32,
    targetYaw = -0.32,
    lastT = 0,
    swing = 0;
  function update(state, x, z, t, move, mobile) {
    const f = state.field,
      w = state.world,
      size = f.size;
    const dt = lastT ? Math.min(64, Math.max(0, t - lastT)) : 16;
    lastT = t;
    if (move) {
      const dx = (move.next % size) - (f.pos % size);
      const dz = Math.floor(move.next / size) - Math.floor(f.pos / size);
      if (dx || dz) targetYaw = Math.atan2(dx, dz);
    }
    const diff = Math.atan2(Math.sin(targetYaw - yaw), Math.cos(targetYaw - yaw));
    yaw += diff * Math.min(1, dt / 34);
    root.rotation.y = yaw;
    root.scale.setScalar(mobile ? 1.27 : 1);
    const walking = !!move && t < move.start + move.ms + 15;
    swing += ((walking ? 1 : 0) - swing) * Math.min(1, dt / 48);
    if (swing < 0.002) swing = 0;
    const phase = t * 0.0215;
    const stride = Math.sin(phase) * swing;
    legs[0].rotation.x = stride * 0.55;
    legs[1].rotation.x = -stride * 0.55;
    const lamp = w.lamp === "hand" || !!f.bag.提灯;
    lantern.visible = lamp;
    mirror.visible = w.mirror === "bag";
    arms[0].rotation.x = -stride * 0.42 - 0.025;
    arms[1].rotation.x = stride * 0.36 - (lamp ? 0.34 : 0.025);
    arms[0].rotation.z = -0.22;
    arms[1].rotation.z = 0.22 + (lamp ? 0.05 : 0);
    rig.position.y = -0.034 * Math.abs(Math.sin(phase)) * swing + Math.sin(t * 0.0034) * 0.005 * (1 - swing);
    rig.rotation.z = stride * 0.016;
    head.rotation.x = 0.02 * Math.sin(phase * 2) * swing + Math.sin(t * 0.0031) * 0.012 * (1 - swing);
    head.rotation.z = -stride * 0.018;
    const sway = Math.sin(t * 0.0042 + 1.1);
    tailA.rotation.x = 0.34 + 0.1 * sway + swing * 0.18 * (0.5 + 0.5 * Math.sin(phase * 2));
    tailA.rotation.z = 0.16 + 0.05 * Math.sin(t * 0.003 + 0.4);
    tailB.rotation.x = 0.48 + 0.12 * Math.sin(t * 0.0042 + 2.2) + swing * 0.2 * (0.5 + 0.5 * Math.cos(phase * 2));
    tailB.rotation.z = -0.17 + 0.06 * Math.sin(t * 0.0035 + 1.7);
    lantern.rotation.x = 0.2 - arms[1].rotation.x * 0.75;
    lantern.rotation.z = -0.06 + 0.04 * stride;
    const blink = (t % 3900) < 105;
    eyePair.scale.y = blink ? 0.24 : 1;
    hlPair.visible = !blink;
    light.intensity = lamp ? 3.35 : f.phase === "夜晚" ? 0.61 : 0;
    // Stand on the actual surface: soles on the bridge deck, planks or
    // stepping stones rather than a fixed pixel margin.
    const crossing = f.tiles.find(([p]) => p === f.pos)?.[2];
    const deck = roadHeight(x, 160) * Math.max(0, 1 - Math.abs(z - 160));
    const ford = inCreek(x, z) && Math.abs(z - 160) > 0.8 && !crossing;
    const onDock = f.anchors.dock === f.pos;
    const standing = deck > 0.02 ? deck + 0.012 : crossing ? 0.181 : onDock ? 0.156 : ford ? -0.158 : 0.008;
    root.position.set(x, standing, z);
    shade.position.set(x, standing + 0.008, z + 0.012);
    shade.rotation.y = deck > 0.02 ? Math.atan((-1.28 * (x - 32)) / 4.84) : 0;
  }
  update.shade = shade;
  update.root = root;
  return update;
}
function motion(scene) {
  const r = random(349);
  const initial = Array.from({ length: 120 }, () => [r() * 18 - 9, r() * 6, r() * 14 - 7]);
  const motes = new T.InstancedMesh(new T.PlaneGeometry(), new T.MeshBasicMaterial({ side: T.DoubleSide }), 512);
  motes.frustumCulled = false;
  const m = new T.Object3D(),
    color = new T.Color();
  function add(x, y, z, w, h, c, angle = 0) {
    if (motes.count >= 512) return;
    m.position.set(x, y, z);
    m.rotation.set(-0.42, 0.3, angle, "YXZ");
    m.scale.set(w, h, 1);
    m.updateMatrix();
    motes.setMatrixAt(motes.count, m.matrix);
    motes.setColorAt(motes.count++, color.set(c));
  }
  scene.add(motes);
  const smokeMap = haloTexture();
  const smoke = Array.from({ length: 8 }, () => {
    const puff = new T.Sprite(
      new T.SpriteMaterial({ map: smokeMap, transparent: true, depthWrite: false, color: 0xfff8e8 })
    );
    scene.add(puff);
    return puff;
  });
  const rayMap = painted(128, (g) => {
    g.scale(2, 2);
    for (let i = 0; i < 64; i++) {
      const w = 1 + i * 0.17;
      g.fillStyle = "rgba(255,249,191," + 0.83 * (1 - i / 64) ** 1.6 + ")";
      g.fillRect(i, 32 - w, 1, 2 * w);
    }
  });
  const beam = new T.Mesh(
    new T.PlaneGeometry(5, 1.08),
    new T.MeshBasicMaterial({
      map: rayMap,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
    })
  );
  scene.add(beam);
  const falls = cascade();
  scene.add(falls.mesh);
  // Three-layer impact effect: a dark teal mist base lowers the background
  // contrast, a high-purity cyan/white core holds the eye, and fine additive
  // sparks and micro arcs sit on top as the high-frequency layer.
  const fallMist = Array.from({ length: 7 }, () => {
    const puff = new T.Sprite(
      new T.SpriteMaterial({ map: smokeMap, color: 0x103843, transparent: true, opacity: 0, depthWrite: false })
    );
    scene.add(puff);
    return puff;
  });
  const fallCore = Array.from({ length: 4 }, (_, i) => {
    const glow = new T.Sprite(
      new T.SpriteMaterial({
        map: smokeMap,
        color: i % 2 ? 0x62e8e6 : 0xf5ffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: i % 2 ? T.NormalBlending : T.AdditiveBlending,
      })
    );
    scene.add(glow);
    return glow;
  });
  const arcMap = painted(64, (g) => {
    g.strokeStyle = "#ffffff";
    g.lineWidth = 2.2;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(6, 56);
    g.lineTo(20, 42);
    g.lineTo(14, 35);
    g.lineTo(33, 25);
    g.lineTo(28, 17);
    g.lineTo(46, 12);
    g.lineTo(59, 7);
    g.stroke();
    g.strokeStyle = "#b8fbff";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(10, 59);
    g.lineTo(24, 47);
    g.lineTo(36, 38);
    g.stroke();
  });
  const SPARKS = 120;
  const sparks = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map: arcMap,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
    }),
    SPARKS
  );
  sparks.frustumCulled = false;
  sparks.visible = false;
  scene.add(sparks);
  const sparkObject = new T.Object3D(),
    sparkColor = new T.Color();
  let sparkCount = 0,
    fallKey = "",
    fallStart = -10;
  function addSpark(x, y, z, w, h, c, rz, ry, rx) {
    if (sparkCount >= SPARKS || c == null) return;
    sparkObject.position.set(x, y, z);
    sparkObject.rotation.set(rx, ry, rz, "YXZ");
    sparkObject.scale.set(w, h, 1);
    sparkObject.updateMatrix();
    sparks.setMatrixAt(sparkCount, sparkObject.matrix);
    sparks.setColorAt(sparkCount++, sparkColor.set(c));
  }
  return (field, fx, t, x, z, mobile) => {
    motes.count = 0;
    const wind = field.wind === "东" ? -1 : 1,
      rain = field.rain;
    const hue = { 春: 0xffd0b0, 夏: 0xfff399, 秋: 0xf99a3a, 冬: 0xe8f4fe }[field.season];
    for (let i = 0; i < (rain ? 120 : mobile ? 36 : 65); i++) {
      const [a, b, c] = initial[i];
      const y = 6 - ((b + t * (rain ? 6 : 0.4 + b * 0.056)) % 6);
      const w = rain ? 0.013 : i % 3 ? 0.028 : 0.061;
      add(
        x + a + Math.sin(t * 0.84 + a) * 0.47 * wind,
        y,
        z + c,
        w,
        rain ? 0.22 : w * 0.74,
        rain ? 0xadcbd7 : hue,
        rain ? -0.28 : t + a
      );
    }
    smoke.forEach((puff, i) => {
      puff.visible = !!fx.smoke;
      if (!fx.smoke) return;
      const [a, b, c] = fx.smoke,
        u = (t * 0.46 + i / smoke.length) % 1;
      puff.position.set(a + wind * (u * 0.18 + u * u * 0.42) + 0.05 * Math.sin(6 * u + t * 2), b + u * 1.31, c);
      puff.scale.setScalar(0.22 + u * 0.76);
      puff.material.opacity = 0.6 * (1 - u);
    });
    if (fx.boat && t % 2.7 < 0.71) add(...fx.boat, 0.17, 0.17, 0xffdd64);
    beam.visible = !!fx.beacon;
    if (fx.beacon) {
      const [a, b, c] = fx.beacon;
      beam.position.set(a + 2.5 * Math.cos(t), b, c + 2.5 * Math.sin(t));
      beam.rotation.y = -t;
    }
    const fall = fx.falls[0];
    if (fall) {
      const key = fall[0] + ":" + fall[1];
      if (key !== fallKey) {
        fallKey = key;
        fallStart = t;
      }
    } else fallKey = "";
    falls.mesh.visible = !!fall;
    for (const puff of fallMist) puff.visible = !!fall;
    for (const core of fallCore) core.visible = !!fall;
    sparkCount = 0;
    if (fall) {
      const [a, c] = fall;
      const power = times[field.phase][4];
      falls.mesh.position.set(a, 0, c);
      falls.uniforms.clock.value = t;
      falls.uniforms.brightness.value = power;
      // Layer 1: dark teal mist base.
      fallMist.forEach((puff, i) => {
        const u = (t * 0.42 + i / fallMist.length) % 1;
        puff.position.set(
          a + 0.48 * Math.sin(i * 4.1 + t * 0.32),
          waterLevel + 0.11 + u * 0.28,
          c + 0.49 + 0.1 * Math.cos(i * 2.3 + t * 0.24)
        );
        puff.scale.setScalar(0.62 + u * 0.78);
        puff.material.opacity = power * 0.4 * (1 - u) * (0.72 + 0.28 * Math.sin(i + t * 0.7));
      });
      // Layer 2: pure cyan and white cores, plus a three-frame white flash
      // when a new waterfall first appears on screen.
      const flash = Math.max(0, 1 - (t - fallStart) / 0.055);
      fallCore.forEach((core, i) => {
        const white = i % 2 === 0;
        const pulse = 0.84 + 0.16 * Math.sin(t * (8.5 + i * 1.7) + i * 2.1);
        core.position.set(
          a + (white ? -0.04 : 0.08) * Math.sin(t * 2.1 + i),
          waterLevel + 0.075 + (white ? 0.02 : 0.06) + 0.03 * Math.sin(t * 2.7 + i * 2),
          c + 0.54 + 0.02 * Math.cos(t * 2.3 + i)
        );
        core.scale.setScalar((white ? 0.22 : 0.5) * pulse + flash * (white ? 0.16 : 0.12));
        core.material.opacity = power * ((white ? 0.92 : 0.5) * pulse + flash * 0.3);
      });
      // Layer 3: high-frequency cyan-white streaks and micro arcs.
      const streaks = mobile ? 26 : 52;
      for (let i = 0; i < streaks; i++) {
        const u = (t * 2.1 + i * 0.618) % 1;
        const arc = i % 4 === 0;
        const sy = waterLevel + 0.075 + u * (arc ? 0.42 : 0.92) - u * u * (arc ? 0.18 : 0.5);
        const slope = (arc ? 0.42 : 0.92) - 2 * u * (arc ? 0.18 : 0.5);
        addSpark(
          a + 0.42 * Math.sin(i * 7.3) + (arc ? 0.12 * Math.sin(t * 17 + i) : 0),
          sy,
          c + 0.5 + 0.18 * Math.sin(i * 3.1 + u * 2.5) + u * 0.22,
          (arc ? 0.16 : 0.075) * (0.6 + u * 0.6),
          (arc ? 0.16 : 0.048) * (1 - u * 0.45),
          i % 3 ? 0x8ff6ff : 0xf4ffff,
          Math.atan2(slope, 0.3 * Math.cos(i * 3.1 + u * 2.5)) + (arc ? 0.7 * Math.sin(t * 18 + i * 3) : 0),
          0.3 + 0.18 * Math.sin(i),
          -0.36
        );
      }
      const arcs = mobile ? 5 : 10;
      for (let i = 0; i < arcs; i++) {
        const flick = (t * 11 + i * 0.47) % 1;
        const angle = (i * 2.399 + t * 1.7) % (Math.PI * 2);
        const radius = 0.18 + 0.28 * (((i * 37) % 10) / 10);
        addSpark(
          a + Math.cos(angle) * radius,
          waterLevel + 0.1 + 0.16 * Math.max(0, Math.sin(angle * 2.3)) + 0.12 * (1 - flick),
          c + 0.5 + Math.sin(angle) * radius * 0.6,
          0.24 + 0.1 * flick,
          0.22 + 0.06 * Math.sin(i),
          i % 2 ? 0xd8ffff : 0x7ff4ff,
          angle + 0.9 + flick * 1.4,
          angle * 0.7,
          -0.48
        );
      }
      for (let i = 0; i < (mobile ? 14 : 28); i++) {
        const u = (t * 1.76 + i * 0.618) % 1;
        add(
          a + 0.48 * Math.sin(i * 7),
          waterLevel + 0.043 + u * (1 - u) * 0.99,
          c + 0.48 + u * 0.34,
          0.027,
          0.041,
          i % 3 ? 0xdbffff : 0xffffff
        );
        add(a + 0.45 * Math.sin(i), waterLevel + 0.019, c + 0.38 + 0.37 * u, 0.168, 0.024, 0x9cefff);
      }
    }
    sparks.visible = sparkCount > 0;
    sparks.count = sparkCount;
    if (sparkCount) {
      sparks.instanceMatrix.needsUpdate = true;
      if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
    }
    for (const [a, c] of fx.mills)
      for (let j = 0; j < 4; j++) {
        const u = t * 0.59 + (j * Math.PI) / 2;
        add(a + 0.48 * Math.cos(u), 1.57 + 0.48 * Math.sin(u), c + 0.56, 0.97, 0.126, 0xffcf7c, u);
      }
    if (field.phase !== "夜晚")
      for (const [a, c] of fx.butterflies)
        for (const j of [-1, 1]) {
          const u = t * 1.4 + a;
          add(
            a + 0.34 * Math.cos(u) + j * 0.069,
            0.53 + 0.162 * Math.sin(u * 2),
            c + 0.23 * Math.sin(u),
            0.095,
            0.063 + 0.086 * Math.abs(Math.sin(t * 8)),
            0xff8a28,
            j * 0.79
          );
        }
    motes.instanceMatrix.needsUpdate = true;
    if (motes.instanceColor) motes.instanceColor.needsUpdate = true;
  };
}
// A ground ring marks a walkable cell. The hover ring is small and soft and
// obeys depth so it tucks behind grass, stones and buildings naturally; the
// long-wish guide stays a brighter gold ring drawn above the scene.
function marker(scene, color, { r0 = 0.43, r1 = 0.51, opacity = 0.9, depthTest = false, y = 0.04 } = {}) {
  const mesh = new T.Mesh(
    new T.RingGeometry(r0, r1, 48),
    new T.MeshBasicMaterial({
      color,
      depthTest,
      transparent: true,
      opacity,
      depthWrite: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = depthTest ? 4 : 10;
  scene.add(mesh);
  return (p, size) => {
    mesh.visible = p != null;
    if (mesh.visible) {
      const x = p % size,
        z = Math.floor(p / size);
      mesh.position.set(x, roadHeight(x, z) + y, z);
      mesh.rotation.y = roadHeight(x, z) ? Math.atan((-1.28 * (x - 32)) / 4.84) : 0;
    }
  };
}

export function createIslandView(canvas) {
  const context = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    powerPreference: "high-performance",
  });
  if (!context) throw Error("WebGL 2 unavailable");
  const renderer = new T.WebGLRenderer({ canvas, context });
  let failed = false;
  renderer.debug.onShaderError = (gl, _program, vs, fs) => {
    console.warn(gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs));
    failed = true;
  };
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(21.35, 24 / 13, 0.5, 54),
    mirror = camera.clone();
  const view = new T.WebGLRenderTarget(1, 1),
    reflection = new T.WebGLRenderTarget(1, 1);
  const post = lens(view.texture),
    land = terrainLayer(),
    lake = waterLayer(reflection.texture);
  // Fill only the pixels where the nearer terrain left an opening.
  lake.mesh.renderOrder = 2;
  const focus = new T.Vector3();
  const walker = { value: new T.Vector3() },
    setModels = village(scene, focus, post.uniforms.time, lake.contact, walker);
  const actors = new T.Group(),
    effects = new T.Group();
  scene.add(land.floor, lake.mesh, actors, effects);
  const player = actor(actors),
    animate = motion(effects);
  const gap = marker(effects, 0xffdc54, { r0: 0.41, r1: 0.49, opacity: 0.95, depthTest: false, y: 0.085 }),
    cursor = marker(effects, 0xfff4bd, { r0: 0.3, r1: 0.365, opacity: 0.58, depthTest: true, y: 0.041 });
  const sun = new T.DirectionalLight(),
    sky = new T.HemisphereLight(0xfff1d1, 0xe1ad8d, 1.57);
  const porch = new T.PointLight(0xffa63b, 1, 3.8, 1.7);
  scene.add(sun, sky, sun.target, porch);
  scene.fog = new T.Fog(0xfff1bc, 23.3, 32.5);
  scene.background = new T.Color();
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(canvas.clientWidth < 640 ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, bottom: -10, top: 10, near: 0.1, far: 44 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.024;
  sun.shadow.bias = -0.00045;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;
  const ray = new T.Raycaster(),
    floor = new T.Plane(new T.Vector3(0, 1, 0), 0),
    target = new T.Vector3();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let current,
    fx,
    last = 0,
    lastMirror = -1,
    mobile,
    cells;
  function setup(state, atlas, x, z) {
    const f = state.field;
    current = state;
    cells = new Set(f.tiles.map(([p]) => p));
    const colors = land.update(f, atlas);
    lake.reset(land.floor.position.x, land.floor.position.z);
    fx = setModels(state, atlas, colors);
    const [fallX, fallZ] = fx.falls[0] ?? [-10, -10];
    lake.uniforms.plunge.value.set(fallX, fallZ + 0.46);
    const [fill, key, power, fog, brightness, shafts] = times[f.phase];
    const cloud = f.rain ? 0.58 : 1;
    sky.color.set(fill);
    sky.groundColor.set(f.phase === "夜晚" ? 0x392f69 : 0xc4957e);
    sky.intensity = f.phase === "夜晚" ? 0.84 : 1.47;
    sun.color.set(key);
    sun.intensity = power * cloud;
    sun.position.set(x - 10, f.phase === "黄昏" ? 5 : 10, z + 1.4);
    sun.target.position.set(x, 0, z);
    scene.fog.color.set(fog);
    scene.background.set(fog);
    const home = f.anchors.home;
    porch.position.set(home % f.size, 0.85, Math.floor(home / f.size) + 0.84);
    porch.intensity = state.world.lamp === "home" || state.world.flower ? 1.54 : 0;
    lake.mesh.position.copy(land.floor.position);
    lake.mesh.position.y = waterLevel;
    lake.uniforms.origin.value.set(land.floor.position.x - 16, land.floor.position.z - 16);
    lake.uniforms.brightness.value = brightness * cloud;
    lake.uniforms.rain.value = Number(f.rain);
    lake.uniforms.autumn.value = f.season === "秋";
    post.uniforms.sun.value = shafts * cloud;
    post.uniforms.night.value = f.phase === "夜晚" ? (f.tiles.length <= 121 ? 1 : 0.36) : 0;
    gap(cells.has(state.longWish?.guide?.cell) ? state.longWish.guide.cell : null, f.size);
    renderer.shadowMap.needsUpdate = true;
    lastMirror = -1;
  }
  function draw(state, atlas, [x, z], t, hover, move) {
    const f = state.field;
    const width = canvas.clientWidth;
    if (!width) return;
    mobile = width < 640;
    // Supersample even on 1x panels so a chip in a stone or a roof seam is
    // smaller than a CSS pixel. Keep the original touch geometry and aspect.
    const density = mobile
      ? Math.min(2.35, Math.max(1.6, devicePixelRatio))
      : Math.min(2, Math.max(1.6, devicePixelRatio));
    // One output pixel now spans half the previous world-space length.
    const pixels = 2 * Math.min(mobile ? 940 : 1680, Math.round(width * density));
    const resized = canvas.width !== pixels;
    if (!resized && state === current && !move && t - last < (reduced.matches ? 110 : mobile ? 32 : 24)) return;
    last = t;
    renderer.info.reset();
    if (resized) {
      const height = 2 * Math.round((pixels * 13) / 48);
      renderer.setSize(pixels, height, false);
      view.setSize(pixels, height);
      reflection.setSize(Math.ceil(pixels * 0.45), Math.ceil(height * 0.45));
      post.uniforms.pixel.value.set(2.88 / pixels, 2.88 / height);
      lake.uniforms.size.value.set(pixels, height);
      lastMirror = -1;
    }
    if (state !== current) setup(state, atlas, x, z);
    const seconds = reduced.matches ? 0 : t * 0.001;
    camera.position.set(x - 5.8, 10.15, z + 17.65);
    camera.lookAt(x + 0.77, 0.65, z - 0.18);
    focus.set(x, roadHeight(x, z) + 0.42, z);
    walker.value.set(x, 0, z);
    player(state, x, z, t, move, mobile);
    if (move && t <= move.start + move.ms + 65) renderer.shadowMap.needsUpdate = true;
    animate(f, fx, seconds, x, z, mobile);
    cursor(cells.has(hover) ? hover : null, f.size);
    lake.uniforms.clock.value = seconds;
    post.uniforms.time.value = seconds;
    // Reflect above-water props about the real water plane. Static scenery
    // can reuse its reflection until the camera or world changes.
    if (fx.water && (lastMirror < 0 || (move && t <= move.start + move.ms + 65))) {
      const plane = lake.mesh.position.y * 2;
      mirror.position.copy(camera.position);
      mirror.position.y = plane - camera.position.y;
      mirror.lookAt(x + 0.77, plane - 0.65, z - 0.18);
      // Keep A in the water reflection, but drop the ground shadow blob,
      // guide rings and airborne particles from the mirror pass.
      land.floor.visible = lake.mesh.visible = effects.visible = player.shade.visible = false;
      renderer.setRenderTarget(reflection);
      renderer.render(scene, mirror);
      land.floor.visible = lake.mesh.visible = effects.visible = player.shade.visible = true;
      lastMirror = t;
    }
    lake.mesh.visible = fx.water;
    renderer.setRenderTarget(view);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(post.quad, post.camera);
    if (failed) throw Error("Island shader compilation failed");
  }
  function pick(u, v) {
    if (!current) return {};
    const f = current.field;
    ray.setFromCamera({ x: 2 * u - 1, y: 1 - 2 * v }, camera);
    if (!ray.ray.intersectPlane(floor, target)) return {};
    // The crest projects above the cell behind it.
    const deck = target.clone();
    for (let j = 0; j < 4; j++) ray.ray.at((roadHeight(deck.x, 160) - ray.ray.origin.y) / ray.ray.direction.y, deck);
    if (roadHeight(deck.x, deck.z) > 0) target.copy(deck);
    // Raised landmarks have a larger silhouette than their ground cell.
    let id,
      nearest = Infinity;
    for (const [key, p] of Object.entries(f.anchors)) {
      if (!cells.has(p) || key === "path" || key === "pier" || (key === "mail" && !current.world.signal)) continue;
      const wide = key === "home" || key === "garden";
      const shifted = wide ? 1.08 : key === "bell" ? 0.5 : key === "grove" || key === "nest" ? 0.4 : 0;
      const h = wide ? 1.32 : key === "rock" && current.world.lighthouse ? 1.56 : key === "bell" ? 0.95 : key === "pool" ? 0.12 : 0.64;
      const bounds = new T.Box3().setFromCenterAndSize(
        new T.Vector3(p % f.size, h, Math.floor(p / f.size) - shifted),
        new T.Vector3(wide ? 2.48 : 1.06, h * 2, wide ? 2.55 : shifted ? 1.55 : 1)
      );
      const hit = ray.ray.intersectBox(bounds, new T.Vector3());
      if (hit && hit.distanceTo(camera.position) < nearest) {
        id = key;
        nearest = hit.distanceTo(camera.position);
      }
    }
    const p = Math.round(target.z) * f.size + Math.round(target.x);
    return { id, p: id ? f.anchors[id] : cells.has(p) ? p : null };
  }
  function dispose() {
    for (const root of [scene, post.quad])
      root.traverse((obj) => {
        obj.geometry?.dispose();
        obj.material?.map?.dispose();
        obj.material?.dispose();
        if (obj.isInstancedMesh) obj.dispose();
      });
    land.grainMap.dispose();
    lake.contacts.dispose();
    sun.shadow.dispose();
    view.dispose();
    reflection.dispose();
    renderer.dispose();
  }
  return { draw, pick, dispose };
}
