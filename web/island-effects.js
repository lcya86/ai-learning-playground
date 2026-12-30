import * as T from "./three.module.min.js";

export function painted(size, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  paint(canvas.getContext("2d"), size);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = T.NearestFilter;
  return map;
}

export function random(seed) {
  let n = seed | 0;
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

// The stone road is scenery on the original walkable village path. The
// separate tide-pool shortcut below it still needs the player's wooden bridge.
// The curve hugs column 32 at every ford so each traversable cell has a foothold.
export const waterLevel = -0.26;
export function creekAt(z) {
  const t = z - 160;
  const spread = Math.max(0, t - 3.2);
  const half = 1.13 - 0.29 * Math.cos(1.81 * t + 0.6) + 0.25 * spread;
  const center = 32 + 0.24 * Math.sin(1.9 * t) - 0.26 * Math.sin(0.86 * t) + 0.32 * spread;
  return [center - half, center + half];
}
export function inCreek(x, z) {
  if (z < 155.5 || z > 168) return false;
  const [west, east] = creekAt(z);
  return x > west && x < east;
}
export function roadHeight(x, z) {
  if (Math.abs(z - 160) > 0.8) return 0;
  const u = (x - 32) / 2.2;
  return 0.64 * Math.max(0, 1 - u * u);
}

// Each ellipse is relative to the cottage. The same margins guide the
// terrain paint and the clumps of grass growing out of it.
export const villageLawns = [
  [-1.28, 2, 3.12, 1.01],
  [0.3, 4.99, 2.25, 0.93],
  [2.62, 4.91, 1.17, 0.81],
  [7.22, 2.32, 1.67, 1.21],
  [9.1, 1.47, 1.3, 0.88],
  [5.31, 3.63, 0.97, 0.85],
  [2.55, 2.13, 0.59, 0.85],
];

const seasons = {
  春: ["#90a24d", "#627837", "#a9be47", "#f5a58f"],
  夏: ["#809842", "#516e38", "#99ad41", "#558436"],
  秋: ["#9e933e", "#68632f", "#daa94c", "#ca883c"],
  冬: ["#dbded4", "#9faeaa", "#ebecdd", "#e8ece2"],
};

export const noiseGLSL = `
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x+q.y)*q.z);
  }
  float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
`;

// A seamless four-cell detail layer keeps tiny mineral flecks and flattened
// grass in place across server snapshots, including the edges of the survey.
function groundDetail() {
  const texture = painted(1024, (g) => {
    const r = random(222);
    g.fillStyle = "#b4b4b4";
    g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 118000; i++) {
      const x = Math.floor(1024 * r()),
        y = Math.floor(1024 * r());
      const w = i < 3100 ? 5 + r() * 11 : 1 + r() * 3,
        h = i < 3100 ? w * 0.6 : 1 + r() * 2;
      g.fillStyle = i % 2 ? "#fff5ce4a" : "#422d1e38";
      for (const xx of x + w > 1024 ? [x, x - 1024] : [x])
        for (const yy of y + h > 1024 ? [y, y - 1024] : [y]) {
          g.fillRect(xx, yy, w | 0, h | 0);
          if (i % 11 === 0) g.fillRect(xx + 1, yy + 1, 2, 2);
        }
    }
    // Tiny chips with a light-facing lip and a short contact shadow.
    for (let i = 0; i < 2600; i++) {
      const x = 4 + Math.floor(r() * 1013),
        y = 6 + Math.floor(r() * 1007);
      const w = 2 + Math.floor(r() ** 3 * 7);
      g.fillStyle = "#412c2166";
      g.fillRect(x + 1, y, w, Math.ceil(w * 0.69));
      g.fillStyle = i % 3 ? "#fff9df80" : "#fbd59e80";
      g.fillRect(x, y - 1, w - 1, Math.ceil(w * 0.57));
    }
  });
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.anisotropy = 4;
  return texture;
}

// Paint a compact, world-aligned survey. Distort the boundaries *in world
// coordinates* so that the shoreline and dirt tracks never swim during a step.
export function terrainLayer() {
  const survey = painted(512, () => {});
  survey.magFilter = T.LinearFilter;
  survey.generateMipmaps = false;
  survey.minFilter = T.LinearFilter;
  const ground = new T.MeshLambertMaterial({ map: survey });
  const grainMap = groundDetail();
  const offset = { value: new T.Vector2() };
  ground.onBeforeCompile = (s) => {
    s.uniforms.origin = offset;
    s.uniforms.grainMap = { value: grainMap };
    s.fragmentShader =
      "uniform vec2 origin; uniform sampler2D grainMap;\n" +
      noiseGLSL +
      s.fragmentShader.replace(
        "#include <map_fragment>",
        `
      vec2 world = origin + vec2(vMapUv.x,1.-vMapUv.y)*32.;
      vec2 p = floor(world*108.)/108.;
      float fine = hash(floor(p*108.));
      float a = noise(p*3.);
      float b = noise(p*9.);
      vec2 warp = vec2(a,noise(p.yx*2.2))-.5;
      vec2 uv = vMapUv+(warp*.25+(b-.5)*.11+(fine-.5)*.07)/32.;
      vec4 land = texture2D(map,uv);
      if(land.a < .49) discard;
      float patches = noise(p*1.3);
      float grain = .50+.33*a+.31*b+.24*fine+.53*(patches-.5);
      float canopy=noise(p*.58)+.27*noise(p*1.53);
      grain *= mix(.58,1.09,smoothstep(.25,.69,canopy));
      float micro=noise(p*vec2(73.,41.)-warp*2.1);
      vec3 soil=texture2D(grainMap,world*.25).rgb;
      // Keep the small-scale strokes together in patches of sun and shade.
      float streaks=noise(p*vec2(25.,13.)+warp*1.9);
      vec3 straw=mix(vec3(.72,.85,.82),vec3(1.21,1.13,.94),
                     smoothstep(.21,.81,patches*.5+streaks*.5));
      diffuseColor.rgb *= land.rgb * grain * (.46 + soil*1.28)*straw*(.955+.09*micro);
      diffuseColor.rgb += max(0.,fine-.91)*vec3(.55,.47,.23);
    `
      );
  };
  const floor = new T.Mesh(new T.PlaneGeometry(32, 32), ground);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  function update(f, atlas) {
    const x = f.pos % f.size,
      z = Math.floor(f.pos / f.size);
    floor.position.set(x, 0, z);
    offset.value.set(x - 16, z - 16);
    const [grass, wood, flowers, leaves] = seasons[f.season];
    const colors = {
      meadow: grass,
      forest: wood,
      flowers,
      bank: grass,
      marsh: "#517853",
      snow: "#ece9da",
      path: "#d5a06a",
      rock: "#968574",
      dry: "#b87641",
      sand: "#c8a26b",
      shoal: "#bd996c",
      cave: "#49414b",
    };
    const g = survey.image.getContext("2d");
    g.setTransform(16, 0, 0, 16, 256 - 16 * x, 256 - 16 * z);
    g.fillStyle = f.phase === "夜晚" ? "#253047" : "#a2a077";
    g.fillRect(x - 16, z - 16, 32, 32);
    for (const [p, icon, , , growth] of f.tiles) {
      const k = atlas.get(p);
      if (!colors[k] || (k === "shoal" && f.high)) {
        g.clearRect((p % f.size) - 0.5, Math.floor(p / f.size) - 0.5, 1, 1);
        continue;
      }
      g.fillStyle = icon === "暗" ? "#161321" : growth ? "#82a54b" : colors[k];
      g.fillRect((p % f.size) - 0.5, Math.floor(p / f.size) - 0.5, 1, 1);
    }
    // Follow the existing village from the front door to the bell and pier.
    const home = f.anchors.home;
    g.translate(home % f.size, Math.floor(home / f.size));
    g.save();
    // Every visible survey is rectangular, even near the map limits.
    const first = f.tiles[0][0],
      last = f.tiles[f.tiles.length - 1][0];
    g.beginPath();
    g.rect(
      (first % f.size) - (home % f.size) - 0.5,
      Math.floor(first / f.size) - Math.floor(home / f.size) - 0.5,
      (last % f.size) - (first % f.size) + 1,
      Math.floor(last / f.size) - Math.floor(first / f.size) + 1
    );
    g.clip();
    g.globalCompositeOperation = "source-atop";
    g.lineCap = "round";
    g.lineWidth = 0.94;
    g.strokeStyle = f.season === "冬" ? "#c6b09b" : "#c99b65";
    g.beginPath();
    g.moveTo(-0.3, 0.65);
    g.bezierCurveTo(2.1, 1.15, 2.8, -0.6, 5, -0.05);
    g.bezierCurveTo(7, 0.4, 9, -0.2, 10, 3);
    g.moveTo(3, 0);
    g.quadraticCurveTo(1.7, -1, 2, -3);
    g.moveTo(3, 0);
    g.lineTo(2, 3);
    g.stroke();
    // Trace the same banks used for the stone and grass instances.
    for (const [a, b, w, h] of villageLawns) {
      g.fillStyle = grass;
      g.beginPath();
      g.ellipse(a, b, w, h, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.translate(-(home % f.size), -Math.floor(home / f.size));
    g.globalCompositeOperation = "destination-out";
    g.beginPath();
    for (let j = 0; j <= 100; j++) {
      const b = 155.5 + j * 0.125;
      g.lineTo(creekAt(b)[0], b);
    }
    for (let j = 100; j >= 0; j--) {
      const b = 155.5 + j * 0.125;
      g.lineTo(creekAt(b)[1], b);
    }
    g.closePath();
    g.fill();
    g.restore();
    survey.needsUpdate = true;
    return { grass, wood, flowers, leaves };
  }
  return { floor, update, grainMap };
}

const vertexShader = `
  varying vec2 vUv;
  void main(){
    vUv=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;

const voronoiGLSL = `
  vec2 hash2(vec2 p) {
    return vec2(hash(p), hash(p + 19.19));
  }
  // Distance to the nearest Voronoi cell boundary (F2 - F1).
  float voronoiEdge(vec2 p) {
    vec2 n=floor(p), f=fract(p);
    float d1=8., d2=8.;
    for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
      vec2 g=vec2(float(i),float(j));
      vec2 o=hash2(n+g);
      vec2 r=g+o-f;
      float d=dot(r,r);
      if(d<d1){d2=d1;d1=d;} else if(d<d2) d2=d;
    }
    return sqrt(d2)-sqrt(d1);
  }
`;

export function waterLayer(reflection) {
  // Stamp the actual waterline once per snapshot. The fine mip follows
  // individual stones, the coarser one estimates the width of the shallows.
  const contacts = painted(1024, () => {});
  contacts.magFilter = T.LinearFilter;
  contacts.colorSpace = T.NoColorSpace;
  const g = contacts.image.getContext("2d");
  function reset(x, z) {
    g.setTransform(32, 0, 0, 32, 512 - x * 32, 512 - z * 32);
    g.clearRect(x - 16, z - 16, 32, 32);
    contacts.needsUpdate = true;
  }
  function contact(x, z, w, d) {
    g.beginPath();
    g.ellipse(x, z, w * 0.45, d * 0.45, 0, 0, Math.PI * 2);
    g.fill();
  }
  const uniforms = {
    lake: { value: reflection },
    bank: { value: contacts },
    plunge: { value: new T.Vector2() },
    clock: { value: 0 },
    brightness: { value: 1 },
    rain: { value: 0 },
    autumn: { value: false },
    size: { value: new T.Vector2() },
    origin: { value: new T.Vector2() },
  };
  const mat = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader:
      noiseGLSL +
      voronoiGLSL +
      `
      uniform sampler2D lake,bank;
      uniform vec2 size, origin, plunge;
      uniform float clock, brightness, rain;
      uniform bool autumn;
      varying vec2 vUv;
      void main() {
        vec2 q = floor((origin+vec2(vUv.x,1.-vUv.y)*32.)*384.)/384.;
        vec2 uv=gl_FragCoord.xy/size;
        vec2 p = vec2(q.x*.94+q.y*.34,q.y*.94-q.x*.34);
        // Broad swells carry smaller, opposing wavelets. Keep both fixed
        // to world space so the reflection breaks up as the camera moves.
        vec2 flow=vec2(clock*.39,-clock*.94);
        float swell=noise(p*vec2(2.2,5.)+flow*.58);
        float wave=noise(p*vec2(3.7,12.)+flow+1.36*swell);
        float chop=noise(p*vec2(9.,31.)-flow*.93+wave);
        float glintNoise=noise(p*vec2(29.,47.)+flow*1.35+chop);
        // Two Voronoi caustic layers drift diagonally across one another.
        // Their overlap is stepped into a few brightness levels instead of
        // relying on a real fluid simulation.
        float cellA=voronoiEdge(p*1.28+vec2(clock*.16,-clock*.25));
        float cellB=voronoiEdge(p*1.72+vec2(-clock*.22,clock*.13)+vec2(.21*sin(cellA*9.+clock*.6),.17*cos(clock*.43)));
        float webA=1.-smoothstep(.0,.12,cellA);
        float webB=1.-smoothstep(.0,.095,cellB);
        float web=floor(clamp(webA*.62+webB*.56,0.,1.)*4.+.5)/4.;
        float stepped=floor(clamp(.58*swell+.3*wave+.12*chop,0.,1.)*6.)/6.;
        float slope=.61*wave+.23*swell+.16*chop;
        float crest=smoothstep(.56,.61,slope);
        vec2 ripple=vec2(chop-.5,slope-.5)*vec2(.012,.095)*(1.+rain*.38);
        float rings=0.;
        if(rain>.5){
          vec2 cell=floor(q*2.);
          float age=fract(clock*1.52+hash(cell));
          vec2 drop=fract(q*2.)-.36-.28*vec2(hash(cell+4.),hash(cell-3.));
          rings=(1.-smoothstep(.01,.052,abs(length(drop)-age*.38)))*(1.-age);
          ripple+=drop*rings*.11;
        }
        vec3 reflected=texture2D(lake,vec2(uv.x,1.-uv.y)+ripple).rgb;
        float nearBank=textureLod(bank,vUv,1.).a;
        float shallow=smoothstep(.035,.38,textureLod(bank,vUv,3.4).a);
        float stones=noise(q*6.+ripple*5.);
        vec3 bed=mix(vec3(.004,.034,.049),vec3(.046,.17,.216),noise(q*1.42));
        bed=mix(bed,mix(vec3(.008,.029,.03),vec3(.19,.158,.094),stones*stones),shallow*.92);
        // Darken the sheltered water and let the sun catch only exposed crests.
        float underArch=(1.-smoothstep(.95,2.46,abs(q.y-160.)))*(1.-smoothstep(1.21,2.,abs(q.x-32.)));
        float sky=(crest*.86+stepped*.18+web*.14)*(1.-shallow*.84);
        vec3 sheen=mix(vec3(.054,.15,.2),vec3(.27,.48,.61),clamp(.55*swell+.45*stepped,0.,1.));
        vec3 water=mix(bed*(.54+slope*.58),sheen,sky*.39)*brightness;
        // A sunlit lantern or leaf keeps its colour. Desaturate the sky
        // reflection toward the stream's blue instead of reflecting beige fog.
        float warm=smoothstep(.07,.34,reflected.r-reflected.b);
        vec3 bounce=mix(reflected*vec3(.26,.49,.65),reflected,warm);
        water+=bounce*(.14+.32*slope)*(1.-.64*shallow);
        float streak=exp(-abs(uv.x-.59+uv.y*.34)*12.);
        float sun=smoothstep(.779,.866,.53*chop+.31*wave+.16*swell+.028*(glintNoise-.5));
        water+=vec3(1.,.89,.63)*sun*(.51+streak*2.33)*brightness;
        water+=vec3(.42,.72,.78)*web*stepped*(.15+.11*crest)*(1.-.55*shallow)*brightness;
        water+=vec3(1.,.92,.74)*crest*smoothstep(.84,.97,glintNoise)*.22*brightness;
        // Interrupted ribbons of foam follow the rocks and spread away
        // from the foot of the waterfall.
        float pulse=.5+.5*sin(clock*1.85+q.y*3.1+q.x*1.7+swell*3.4);
        float band=.115+.07*pulse+.105*(wave-.5);
        float rim=1.-smoothstep(.018,.118,abs(nearBank-band));
        float shoreMask=smoothstep(.028,.28,nearBank);
        float foam=rim*shoreMask*smoothstep(.3,.78,.62*wave+.38*chop)*(.62+.38*pulse);
        float tight=1.-smoothstep(.0,.05,abs(nearBank-(.07+.035*pulse)));
        float edgeFoam=tight*shoreMask*pulse*.6;
        float fall=length((q-plunge)*vec2(1.,1.42));
        float spray=(1.-smoothstep(.14,1.08,fall))*(.5+.5*sin(fall*23.-clock*6.+wave*4.));
        water+=vec3(.66,.89,.88)*brightness*((foam+edgeFoam*.34)*.54+rings*.39+spray*.61);
        if(autumn && shallow>.02){
          // Fallen leaves drift through the margins with the current.
          vec2 drift=(q-vec2(.068*sin(clock+q.y),clock*.16))*.66;
          vec2 cell=floor(drift);
          float seed=hash(cell);
          vec2 d=fract(drift)-.22-.56*vec2(seed,hash(cell+2.));
          float a=seed*6.28+clock*.83;
          vec2 blade=mat2(cos(a),sin(a),-sin(a),cos(a))*d;
          float leaf=1.-smoothstep(.036,.049,abs(blade.x)+abs(blade.y)*1.75);
          vec3 ochre=mix(vec3(.65,.16,.028),vec3(1.,.56,.069),step(0.,blade.y));
          water=mix(water,ochre*brightness,leaf*smoothstep(.02,.29,shallow)*(1.-nearBank));
        }
        water*=1.-.79*underArch;
        gl_FragColor=vec4(water,1.);
      }
    `,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(32, 32), mat);
  mesh.rotation.x = -Math.PI / 2;
  return { mesh, uniforms, reset, contact, contacts };
}

// One full-screen pass: a narrow focal band around A, warm shafts through
// the canopy, bright-edge scattering and a cooler falloff at the corners.
export function lens(texture) {
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const uniforms = {
    frame: { value: texture },
    pixel: { value: new T.Vector2() },
    sun: { value: 1 },
    night: { value: 0 },
    time: { value: 0 },
  };
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      depthTest: false,
      depthWrite: false,
      fragmentShader: `
      uniform sampler2D frame;
      uniform vec2 pixel;
      uniform float sun,time,night;
      varying vec2 vUv;
      void main(){
        vec2 uv=vUv;
        float blur=smoothstep(.31,.57,abs(uv.y-.51));
        vec3 center=texture2D(frame,uv).rgb;
        vec3 soft=vec3(0.);
        if(blur>.002||max(max(center.r,center.g),center.b)>.52){
        for(int i=0;i<10;i++){
          float t=float(i)*2.4;
          vec2 d=vec2(cos(t),sin(t))*sqrt(float(i)+.5);
          soft+=texture2D(frame,uv+d*pixel*(.48+1.13*blur)).rgb;
        }
        soft*=.1;
        }else soft=center;
        vec3 color=mix(center,soft,blur*.94);
        color=mix(color,vec3(dot(color,vec3(.22,.71,.07))),.082);
        color+=max(soft-.55,vec3(0.))*.21;
        float ray=uv.x+.49*uv.y+.005*sin(time*.36);
        float haze=exp(-abs(ray-.713)*9.)*(.67+.11*sin(87.*ray)+.22*sin(46.*ray));
        float beam = exp(-abs(ray-.71)*64.)+.36*exp(-abs(ray-.676)*100.)+.46*exp(-abs(ray-.78)*112.);
        float daylight=smoothstep(.39,1.,uv.y);
        color+=vec3(1.,.78,.42)*sun*daylight*(.02+.4*haze+.34*beam);
        color*=1.12-.85*dot(uv-.5,uv-.5);
        // Dissolve the boundary of the smaller unlit exploration radius.
        vec2 fromHero=(uv-vec2(.45,.48))*vec2(1.66,1.46);
        float fog=smoothstep(.28,.65,length(fromHero));
        color=mix(color,vec3(.005,.012,.035),fog*night);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }
    `,
    })
  );
  quad.position.z = -1;
  return { quad, camera, uniforms };
}

// A curved curtain of water: distance fallen is quadratic in flight time.
// Advect the highlights at the same speed as the falling sheet.
export function cascade() {
  const uniforms = { clock: { value: 0 }, brightness: { value: 1 } };
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1, 20, 16),
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv=uv;
        float t=1.-uv.y;
        vec3 p=vec3(position.x*(1.29-.25*t+.19*t*t*t),1.01-1.27*t*t,-.38+t*.84);
        p.z+=.045*sin(uv.x*27.)+.032*sin(uv.x*12.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader:
        noiseGLSL +
        `
      uniform float clock,brightness;
      varying vec2 vUv;
      void main(){
        vec2 p=floor(vUv*768.)/768.;
        float fine=noise(vec2(p.x*52.,p.y*6.+clock*7.));
        float fine2=noise(vec2(p.x*139.,p.y*17.+clock*11.));
        float vein=noise(vec2(p.x*21.,p.y*2.+clock*2.5));
        float split=abs(p.x-.34+.016*sin(p.y*9.)+.019*(fine-.5));
        if(abs(p.x-.5)>.461+.082*(fine-.5) || split<.065*smoothstep(.1,.71,p.y))discard;
        float froth=smoothstep(.64,.9,fine*.42+vein*.46+fine2*.12);
        float mist=1.-smoothstep(.02,.25,p.y);
        float stream=noise(vec2(p.x*14.,p.y*.89));
        vec3 face=mix(vec3(.016,.064,.089),vec3(.49,.77,.74),vein*.38+fine*.15+fine2*.09+stream*.38);
        vec3 rim=vec3(.91,.98,.9)*(froth+mist*.44+.32*smoothstep(.8,1.,p.y)+.08*max(fine2-.55,0.));
        gl_FragColor=vec4((face+rim)*brightness,1.);
      }`,
    })
  );
  mesh.visible = false;
  return { mesh, uniforms };
}
