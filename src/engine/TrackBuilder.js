import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function createRoadTextures(track) {
  const colCanvas = document.createElement('canvas');
  colCanvas.width = 512;
  colCanvas.height = 512;
  const ctx = colCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d');

  ctx.fillStyle = track.roadBaseColor;
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  const rng = mulberry32(1337 + track.id.length * 97);

  if (track.id === 'jungle') {
    // Ancient stone flagstones
    const rows = 8;
    const cols = 4;
    const rh = 512 / rows;
    const cw = 440 / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = 36 + c * cw + offset;
        const y = r * rh;
        const shade = Math.floor((rng() - 0.5) * 26);
        ctx.fillStyle = `rgba(${110 + shade}, ${118 + shade}, ${98 + shade}, 0.55)`;
        ctx.fillRect(x + 3, y + 3, cw - 6, rh - 6);
        bctx.fillStyle = `rgb(${155 + shade}, ${155 + shade}, ${155 + shade})`;
        bctx.fillRect(x + 3, y + 3, cw - 6, rh - 6);
      }
    }
    // Moss patches near edges
    for (let i = 0; i < 65; i++) {
      const mx = rng() > 0.5 ? 38 + rng() * 65 : 409 + rng() * 65;
      const my = rng() * 512;
      ctx.fillStyle = 'rgba(34, 139, 54, 0.28)';
      ctx.beginPath();
      ctx.arc(mx, my, 8 + rng() * 14, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Fine surface grain & ripples
    for (let i = 0; i < 5200; i++) {
      const x = rng() * 512;
      const y = rng() * 512;
      const alpha = rng() * 0.13;
      const bright = rng() > 0.5;
      ctx.fillStyle = bright ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      ctx.fillRect(x, y, 2 + rng() * 4, 2 + rng() * 5);
      bctx.fillStyle = bright ? 'rgba(225,225,225,0.22)' : 'rgba(40,40,40,0.22)';
      bctx.fillRect(x, y, 3, 4);
    }
  }

  // Tire track wear bands
  ctx.fillStyle = 'rgba(0, 0, 0, 0.11)';
  ctx.fillRect(122, 0, 58, 512);
  ctx.fillRect(332, 0, 58, 512);

  // Center dashed stripe
  ctx.fillStyle = track.roadStripeColor;
  for (let y = 16; y < 512; y += 128) {
    ctx.fillRect(247, y, 18, 72);
  }

  // Raised kerbs (left & right)
  const kerbW = 38;
  const segH = 64;
  for (let y = 0; y < 512; y += segH) {
    const isA = (y / segH) % 2 === 0;
    ctx.fillStyle = isA ? track.kerbA : track.kerbB;
    ctx.fillRect(0, y, kerbW, segH);
    ctx.fillRect(512 - kerbW, y, kerbW, segH);

    bctx.fillStyle = isA ? '#e0e0e0' : '#b8b8b8';
    bctx.fillRect(0, y, kerbW, segH);
    bctx.fillRect(512 - kerbW, y, kerbW, segH);
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}

function createLiquidTexture(type) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const rng = mulberry32(type === 'lava' ? 999 : 444);

  if (type === 'lava') {
    ctx.fillStyle = '#3b0a0a';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 42; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const r = 18 + rng() * 34;
      const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(0, 'rgba(255, 224, 90, 0.92)');
      grad.addColorStop(0.45, 'rgba(249, 115, 22, 0.72)');
      grad.addColorStop(1, 'rgba(185, 28, 28, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 70; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const w = 22 + rng() * 44;
      ctx.fillStyle = rng() > 0.35 ? 'rgba(56, 189, 248, 0.35)' : 'rgba(224, 242, 254, 0.25)';
      ctx.beginPath();
      ctx.ellipse(x, y, w, 6 + rng() * 8, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(26, 26);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCheckeredTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const sq = 32;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 256; x += sq) {
      ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#ffffff' : '#111827';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBoostTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#071a2f';
  ctx.fillRect(0, 0, 256, 256);

  const colors = ['#22d3ee', '#ffcf33', '#34d399'];
  for (let i = 0; i < 3; i++) {
    const yBase = 48 + i * 74;
    ctx.strokeStyle = colors[i];
    ctx.lineWidth = 24;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(42, yBase + 42);
    ctx.lineTo(128, yBase);
    ctx.lineTo(214, yBase + 42);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRampTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#78350f';
  ctx.fillRect(0, 0, 256, 256);
  // Wood plank seams
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 3, 256);
  }
  ctx.fillStyle = '#fbbf24';
  for (let y = 0; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(40, y + 48);
    ctx.lineTo(128, y + 12);
    ctx.lineTo(216, y + 48);
    ctx.lineTo(188, y + 48);
    ctx.lineTo(128, y + 24);
    ctx.lineTo(68, y + 48);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Samples a closed spline track and builds detailed 3D road, terrain, animated sea/lava,
 * guardrails, countdown gantry, overhead arches, clouds, and themed scenery props.
 */
export class TrackBuilder {
  constructor(trackConfig, sampleCount = 750) {
    this.config = trackConfig;
    this.sampleCount = sampleCount;
    this.group = new THREE.Group();
    this.roadWidth = trackConfig.roadWidth;
    this.halfWidth = trackConfig.roadWidth * 0.5;

    const pts = trackConfig.controlPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
    this.totalLength = this.curve.getLength();

    this.frames = [];
    for (let i = 0; i < sampleCount; i++) {
      const s = i / sampleCount;
      const pos = this.curve.getPointAt(s);
      const tangent = this.curve.getTangentAt(s).normalize();
      const right = new THREE.Vector3().crossVectors(tangent, UP).normalize();
      const up = new THREE.Vector3().crossVectors(right, tangent).normalize();
      this.frames.push({ index: i, s, pos, tangent, right, up });
    }

    this.ramps = trackConfig.ramps || [];
    this.boostPads = trackConfig.boostPads || [];
    this.obstacles = [];
    this.boostTexture = null;
    this.liquidTexture = null;
    this._animatedProps = [];
    this._clouds = [];
    this._startLightMats = [];
  }

  build(scene) {
    this._buildSurroundings();
    this._buildSculptedTerrain();
    this._buildRoadRibbon();
    this._buildGuardrails();
    this._buildStartFinish();
    this._buildOverheadArches();
    this._buildRamps();
    this._buildBoostPads();
    this._buildObstacles();
    this._buildThemedProps();
    this._buildClouds();

    scene.add(this.group);
    return this.group;
  }

  _buildSurroundings() {
    const cfg = this.config;
    const isLava = cfg.surroundType === 'lava';
    const isOcean = cfg.surroundType === 'ocean';

    if (isOcean || isLava) {
      this.liquidTexture = createLiquidTexture(isLava ? 'lava' : 'ocean');
      const planeGeo = new THREE.PlaneGeometry(2400, 2400);
      planeGeo.rotateX(-Math.PI / 2);

      const mat = new THREE.MeshStandardMaterial({
        map: this.liquidTexture,
        color: isLava ? '#ffffff' : '#38bdf8',
        emissive: isLava ? '#ea580c' : '#0369a1',
        emissiveIntensity: isLava ? 0.65 : 0.16,
        roughness: isOcean ? 0.16 : 0.55,
        metalness: isOcean ? 0.35 : 0.1,
      });

      const sea = new THREE.Mesh(planeGeo, mat);
      sea.position.y = -2.2;
      sea.receiveShadow = true;
      this.group.add(sea);
    } else {
      const planeGeo = new THREE.PlaneGeometry(2400, 2400);
      planeGeo.rotateX(-Math.PI / 2);
      const floor = new THREE.Mesh(
        planeGeo,
        new THREE.MeshStandardMaterial({ color: '#143b24', roughness: 0.94 })
      );
      floor.position.y = -2.4;
      floor.receiveShadow = true;
      this.group.add(floor);
    }
  }

  _buildSculptedTerrain() {
    const cfg = this.config;
    const size = 940;
    const segs = 84;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const posAttr = geo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);

    const lowColor = new THREE.Color(
      cfg.propTheme === 'beach' ? '#f3d493' : cfg.propTheme === 'volcano' ? '#2c1e1d' : '#1e4d2b'
    );
    const highColor = new THREE.Color(
      cfg.propTheme === 'beach' ? '#d9a95b' : cfg.propTheme === 'volcano' ? '#57281e' : '#326e3c'
    );

    const safeRadius = this.halfWidth + 10.0;

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);

      let minDistSq = Infinity;
      let nearestY = 0;
      for (let f = 0; f < this.frames.length; f += 3) {
        const fp = this.frames[f].pos;
        const dx = x - fp.x;
        const dz = z - fp.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDistSq) {
          minDistSq = dSq;
          nearestY = fp.y;
        }
      }

      const dist = Math.sqrt(minDistSq);
      const wave =
        Math.sin(x * 0.025) * Math.cos(z * 0.025) * 6.5 +
        Math.sin((x + z) * 0.014) * 5.2 +
        Math.cos(x * 0.055 - z * 0.045) * 2.1;

      const hillStrength = cfg.propTheme === 'volcano' ? 1.9 : cfg.propTheme === 'jungle' ? 1.5 : 0.9;
      const blendOut = smoothstep(safeRadius, safeRadius + 46, dist);

      const radialDist = Math.hypot(x, z);
      const rimDip = cfg.propTheme === 'jungle' ? 0 : smoothstep(320, 440, radialDist) * -10.5;

      let y = nearestY - 2.6;
      if (dist > safeRadius) {
        const hillY = nearestY - 1.4 + Math.max(0, wave + 3.8) * hillStrength + rimDip;
        y = THREE.MathUtils.lerp(nearestY - 2.6, hillY, blendOut);
      }

      if (dist < safeRadius + 2.5) {
        y = Math.min(y, nearestY - 2.6);
      }

      posAttr.setY(i, y);

      const cMix = THREE.MathUtils.clamp((y + 2) / 18, 0, 1);
      const c = lowColor.clone().lerp(highColor, cMix);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.03,
    });
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = true;
    this.group.add(terrain);
  }

  _buildRoadRibbon() {
    const N = this.sampleCount;
    const halfW = this.halfWidth;
    const skirtDepth = 14;

    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= N; i++) {
      const frame = this.frames[i % N];
      const vCoord = (i / N) * (this.totalLength / 14);

      const leftTop = frame.pos.clone().addScaledVector(frame.right, -halfW);
      const rightTop = frame.pos.clone().addScaledVector(frame.right, halfW);
      const leftBot = leftTop.clone().addScaledVector(frame.right, -3.8);
      leftBot.y -= skirtDepth;
      const rightBot = rightTop.clone().addScaledVector(frame.right, 3.8);
      rightBot.y -= skirtDepth;

      positions.push(
        leftBot.x, leftBot.y, leftBot.z,
        leftTop.x, leftTop.y, leftTop.z,
        rightTop.x, rightTop.y, rightTop.z,
        rightBot.x, rightBot.y, rightBot.z
      );

      normals.push(
        -frame.right.x, 0.35, -frame.right.z,
        frame.up.x, frame.up.y, frame.up.z,
        frame.up.x, frame.up.y, frame.up.z,
        frame.right.x, 0.35, frame.right.z
      );

      uvs.push(0, vCoord, 0, vCoord, 1, vCoord, 1, vCoord);
    }

    for (let i = 0; i < N; i++) {
      const row = i * 4;
      const next = (i + 1) * 4;
      indices.push(row + 1, next + 1, next + 2, row + 1, next + 2, row + 2);
      indices.push(row + 0, next + 0, next + 1, row + 0, next + 1, row + 1);
      indices.push(row + 2, next + 2, next + 3, row + 2, next + 3, row + 3);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const { map, bumpMap } = createRoadTextures(this.config);
    const roadMat = new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      bumpScale: 0.22,
      roughness: 0.82,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });

    const roadMesh = new THREE.Mesh(geo, roadMat);
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);
  }

  _buildGuardrails() {
    // Place crisp 3D roadside posts along edges every ~6 frames where elevated or curving
    const postGeo = new THREE.CylinderGeometry(0.18, 0.22, 1.35, 8);
    const matA = new THREE.MeshStandardMaterial({ color: this.config.kerbA, roughness: 0.45 });
    const matB = new THREE.MeshStandardMaterial({ color: this.config.kerbB, roughness: 0.45 });

    for (let i = 0; i < this.frames.length; i += 6) {
      const prev = this.frames[(i - 3 + this.sampleCount) % this.sampleCount];
      const f = this.frames[i];
      const next = this.frames[(i + 3) % this.sampleCount];
      const turnDot = prev.tangent.dot(next.tangent);
      const showPosts = f.pos.y > 2.0 || turnDot < 0.992;
      if (!showPosts) continue;

      const mat = ((i / 6) % 2 === 0) ? matA : matB;
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, mat);
        const p = f.pos.clone().addScaledVector(f.right, side * (this.halfWidth + 0.85));
        post.position.set(p.x, p.y + 0.65, p.z);
        post.castShadow = true;
        this.group.add(post);
      }
    }
  }

  _buildStartFinish() {
    const f = this.frames[0];
    const group = new THREE.Group();
    group.position.copy(f.pos);

    const basis = new THREE.Matrix4().makeBasis(
      f.right.clone().negate(),
      f.up,
      f.tangent
    );
    group.quaternion.setFromRotationMatrix(basis);

    const checkTex = createCheckeredTexture();
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(this.roadWidth * 0.88, 4.4),
      new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.55 })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.y = 0.06;
    strip.receiveShadow = true;
    group.add(strip);

    const pillarMat = new THREE.MeshStandardMaterial({
      color: this.config.kerbA,
      roughness: 0.35,
      metalness: 0.35,
    });
    const metalMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.7 });
    const bannerMat = new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.4 });

    const span = this.roadWidth + 3.2;
    for (const side of [-1, 1]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 2.2), metalMat);
      base.position.set(side * (span * 0.5), 0.7, 0);
      group.add(base);

      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 10.2, 14), pillarMat);
      pillar.position.set(side * (span * 0.5), 5.1, 0);
      pillar.castShadow = true;
      group.add(pillar);
    }

    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(span + 2.0, 2.3, 1.4), bannerMat);
    crossBeam.position.set(0, 9.6, 0);
    crossBeam.castShadow = true;
    group.add(crossBeam);

    // 3 Countdown Light Pods hanging below banner
    const housing = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.3, 0.9), metalMat);
    housing.position.set(0, 7.9, 0);
    group.add(housing);

    this._startLightMats = [];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: '#27272a',
        emissive: '#000000',
        emissiveIntensity: 0,
        roughness: 0.2,
      });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), mat);
      bulb.position.set((i - 1) * 1.7, 7.9, -0.45);
      group.add(bulb);
      this._startLightMats.push(mat);
    }

    this.group.add(group);
  }

  setStartLights(stage) {
    // stage: 3, 2, 1 (red), 'go' (bright green), or null (off)
    if (!this._startLightMats.length) return;
    for (let i = 0; i < 3; i++) {
      const mat = this._startLightMats[i];
      if (stage === 'go') {
        mat.color.set('#22c55e');
        mat.emissive.set('#22c55e');
        mat.emissiveIntensity = 2.4;
      } else if (typeof stage === 'number' && stage >= 1) {
        const lit = i <= (3 - stage);
        mat.color.set(lit ? '#ef4444' : '#27272a');
        mat.emissive.set(lit ? '#ef4444' : '#000000');
        mat.emissiveIntensity = lit ? 2.2 : 0;
      } else {
        mat.color.set('#27272a');
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 0;
      }
    }
  }

  _buildOverheadArches() {
    const theme = this.config.propTheme;
    const candidates = [0.36, 0.52, 0.89];

    for (const s of candidates) {
      // Skip if too close to any ramp
      const nearRamp = this.ramps.some((r) => s >= r.sStart - 0.03 && s <= r.sEnd + 0.03);
      if (nearRamp) continue;

      const f = this.getFrameAtS(s);
      const g = new THREE.Group();
      g.position.copy(f.pos);
      const basis = new THREE.Matrix4().makeBasis(f.right.clone().negate(), f.up, f.tangent);
      g.quaternion.setFromRotationMatrix(basis);

      const span = this.roadWidth + 7.5;
      if (theme === 'beach') {
        const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
        const roofMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.9 });
        const lanternMat = new THREE.MeshStandardMaterial({
          color: '#fef08a',
          emissive: '#f59e0b',
          emissiveIntensity: 1.4,
        });

        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 12.5, 10), woodMat);
          post.position.set(side * (span * 0.5), 6.2, 0);
          post.castShadow = true;
          g.add(post);

          const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), lanternMat);
          lantern.position.set(side * (span * 0.5 - 1.6), 10.6, 0);
          g.add(lantern);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 4, 1.4, 2.2), woodMat);
        beam.position.set(0, 12.2, 0);
        beam.castShadow = true;
        g.add(beam);

        const thatch = new THREE.Mesh(new THREE.ConeGeometry(span * 0.58, 2.8, 4), roofMat);
        thatch.rotation.y = Math.PI / 4;
        thatch.scale.set(1, 1, 0.22);
        thatch.position.set(0, 13.8, 0);
        g.add(thatch);
      } else if (theme === 'volcano') {
        const rockMat = new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.92 });
        const crystalMat = new THREE.MeshStandardMaterial({
          color: '#fb923c',
          emissive: '#ea580c',
          emissiveIntensity: 1.1,
          roughness: 0.25,
        });

        for (const side of [-1, 1]) {
          const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 2.1, 13, 6), rockMat);
          pillar.position.set(side * (span * 0.5), 6.2, 0);
          pillar.rotation.z = side * 0.14;
          pillar.castShadow = true;
          g.add(pillar);

          const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), crystalMat);
          crystal.position.set(side * (span * 0.5 - 1.8), 10.5, 0);
          g.add(crystal);
        }
        const bridge = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2, 0), rockMat);
        bridge.scale.set(span / 5.2, 0.65, 1.1);
        bridge.position.set(0, 12.6, 0);
        bridge.castShadow = true;
        g.add(bridge);
      } else {
        const stoneMat = new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.9 });
        const goldMat = new THREE.MeshStandardMaterial({
          color: '#fde047',
          emissive: '#ca8a04',
          emissiveIntensity: 0.7,
        });

        for (const side of [-1, 1]) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(2.4, 12.2, 2.4), stoneMat);
          col.position.set(side * (span * 0.5), 6.1, 0);
          col.castShadow = true;
          g.add(col);

          const torch = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), goldMat);
          torch.position.set(side * (span * 0.5), 12.8, 0);
          g.add(torch);
        }
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(span + 4.5, 2.2, 3.0), stoneMat);
        lintel.position.set(0, 12.4, 0);
        lintel.castShadow = true;
        g.add(lintel);
      }

      this.group.add(g);
    }
  }

  _buildRamps() {
    const rampTex = createRampTexture();
    const rampMat = new THREE.MeshStandardMaterial({
      map: rampTex,
      roughness: 0.7,
    });

    for (const ramp of this.ramps) {
      const steps = 12;
      const halfRampW = (ramp.width || 10) * 0.5;
      const positions = [];
      const uvs = [];
      const indices = [];

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const s = (ramp.sStart + (ramp.sEnd - ramp.sStart) * t) % 1;
        const frame = this.getFrameAtS(s);
        const h = ramp.height * Math.pow(t, 1.15);

        const c = frame.pos.clone().addScaledVector(frame.right, ramp.lateral || 0);
        const left = c.clone().addScaledVector(frame.right, -halfRampW);
        const right = c.clone().addScaledVector(frame.right, halfRampW);

        positions.push(
          left.x, left.y + h + 0.05, left.z,
          right.x, right.y + h + 0.05, right.z,
          left.x, left.y, left.z,
          right.x, right.y, right.z
        );
        uvs.push(0, t * 2, 1, t * 2, 0, t * 2, 1, t * 2);
      }

      for (let i = 0; i < steps; i++) {
        const r = i * 4;
        const n = (i + 1) * 4;
        indices.push(r + 0, n + 0, n + 1, r + 0, n + 1, r + 1);
        indices.push(r + 2, n + 2, n + 0, r + 2, n + 0, r + 0);
        indices.push(r + 1, n + 1, n + 3, r + 1, n + 3, r + 3);
      }
      const last = steps * 4;
      indices.push(last + 0, last + 2, last + 3, last + 0, last + 3, last + 1);

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, rampMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  _buildBoostPads() {
    this.boostTexture = createBoostTexture();
    const padMat = new THREE.MeshStandardMaterial({
      map: this.boostTexture,
      emissive: '#0ea5e9',
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });

    for (const pad of this.boostPads) {
      const frame = this.getFrameAtS(pad.s);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 7.6), padMat);
      const pos = frame.pos.clone().addScaledVector(frame.right, pad.lateral || 0);
      mesh.position.copy(pos);
      mesh.position.y += 0.08;

      const basis = new THREE.Matrix4().makeBasis(
        frame.right.clone().negate(),
        frame.up,
        frame.tangent
      );
      mesh.quaternion.setFromRotationMatrix(basis);
      mesh.rotateX(-Math.PI / 2);
      this.group.add(mesh);
    }
  }

  _isSafePropSpot(pos, minClearance) {
    const minSq = minClearance * minClearance;
    for (let i = 0; i < this.frames.length; i += 2) {
      const fp = this.frames[i].pos;
      const dx = pos.x - fp.x;
      const dz = pos.z - fp.z;
      if (dx * dx + dz * dz < minSq) return false;
    }
    return true;
  }

  _buildObstacles() {
    const specs = this.config.obstacles || [];
    const theme = this.config.propTheme;
    this.obstacles = [];

    for (const spec of specs) {
      const frame = this.getFrameAtS(spec.s);
      const basePos = frame.pos.clone().addScaledVector(frame.right, spec.lateral || 0);
      const g = new THREE.Group();
      g.position.copy(basePos);

      if (spec.kind === 'crate') {
        const wood = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 2.2, 2.6),
          new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.78 })
        );
        wood.position.y = 1.1;
        wood.castShadow = true;
        g.add(wood);

        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(2.7, 0.45, 2.7),
          new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.5 })
        );
        stripe.position.y = 1.1;
        g.add(stripe);

        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.6, 1.1, 10),
          new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.4 })
        );
        cone.position.y = 2.75;
        cone.castShadow = true;
        g.add(cone);
      } else if (spec.kind === 'rock') {
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(spec.radius || 2.4, 1),
          new THREE.MeshStandardMaterial({
            color: theme === 'volcano' ? '#292524' : '#78716c',
            emissive: theme === 'volcano' ? '#7c2d12' : '#000000',
            emissiveIntensity: theme === 'volcano' ? 0.35 : 0,
            roughness: 0.9,
          })
        );
        rock.position.y = (spec.radius || 2.4) * 0.68;
        rock.castShadow = true;
        g.add(rock);
      } else if (spec.kind === 'pillar') {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(1.4, 1.7, 5.2, 8),
          new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.9 })
        );
        pillar.position.y = 2.6;
        pillar.castShadow = true;
        g.add(pillar);

        const trim = new THREE.Mesh(
          new THREE.CylinderGeometry(1.75, 1.75, 0.55, 8),
          new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.4 })
        );
        trim.position.y = 4.9;
        g.add(trim);
      } else if (spec.kind === 'patrol') {
        if (theme === 'beach') {
          // Giant Red Beach Crab
          const crabMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 });
          const shell = new THREE.Mesh(new THREE.SphereGeometry(1.65, 14, 12), crabMat);
          shell.scale.set(1.35, 0.65, 1.0);
          shell.position.y = 1.05;
          shell.castShadow = true;
          g.add(shell);

          for (const side of [-1, 1]) {
            const claw = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 10), crabMat);
            claw.position.set(side * 1.6, 1.55, 1.15);
            g.add(claw);
            for (let l = -1; l <= 1; l++) {
              const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 1.2, 6), crabMat);
              leg.position.set(side * 1.9, 0.55, l * 0.75);
              leg.rotation.z = side * 0.5;
              g.add(leg);
            }
          }
          const eyeMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
          for (const ex of [-0.55, 0.55]) {
            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), eyeMat);
            eye.position.set(ex, 1.7, 1.1);
            g.add(eye);
          }
        } else if (theme === 'volcano') {
          // Rolling Glowing Lava Boulder
          const boulder = new THREE.Mesh(
            new THREE.DodecahedronGeometry(spec.radius || 2.4, 1),
            new THREE.MeshStandardMaterial({
              color: '#1c1917',
              emissive: '#ea580c',
              emissiveIntensity: 0.75,
              roughness: 0.75,
            })
          );
          boulder.position.y = spec.radius || 2.4;
          boulder.castShadow = true;
          g.add(boulder);
        } else {
          // Sliding Ancient Stone Golem Block
          const golem = new THREE.Mesh(
            new THREE.BoxGeometry(3.4, 3.6, 2.8),
            new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.9 })
          );
          golem.position.y = 1.8;
          golem.castShadow = true;
          g.add(golem);

          const eyeMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
          for (const ex of [-0.75, 0.75]) {
            const eye = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 2.9), eyeMat);
            eye.position.set(ex, 2.4, 0);
            g.add(eye);
          }
        }
      } else if (spec.kind === 'slow') {
        const r = spec.radius || 4.8;
        const patchMat = new THREE.MeshStandardMaterial({
          color: theme === 'volcano' ? '#ea580c' : theme === 'jungle' ? '#365314' : '#713f12',
          emissive: theme === 'volcano' ? '#dc2626' : '#000000',
          emissiveIntensity: theme === 'volcano' ? 0.85 : 0,
          roughness: theme === 'beach' ? 0.3 : 0.75,
          transparent: true,
          opacity: 0.92,
        });
        const patch = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, 0.1, 20), patchMat);
        patch.position.y = 0.06;
        g.add(patch);
      }

      this.group.add(g);
      this.obstacles.push({
        spec,
        frame,
        mesh: g,
        pos: basePos.clone(),
        radius: spec.radius || 2.2,
        kind: spec.kind,
        active: true,
        respawnTimer: 0,
        phase: spec.phase || 0,
      });
    }
  }

  _buildThemedProps() {
    const theme = this.config.propTheme;
    const rng = mulberry32(theme === 'beach' ? 101 : theme === 'volcano' ? 202 : 303);
    const minClearance = this.halfWidth + 10.5;

    for (let i = 0; i < this.frames.length; i += 7) {
      const f = this.frames[i];
      for (const side of [-1, 1]) {
        if (rng() > 0.74) continue;
        const dist = this.halfWidth + 11.5 + rng() * 38;
        const pos = f.pos.clone().addScaledVector(f.right, side * dist);
        if (!this._isSafePropSpot(pos, minClearance)) continue;

        pos.y = Math.max(-1.6, f.pos.y - 1.0);

        if (theme === 'beach') {
          const roll = rng();
          if (roll < 0.62) {
            this.group.add(createDetailedPalmTree(pos, rng));
          } else if (roll < 0.85) {
            this.group.add(this._createBeachUmbrella(pos, rng));
          } else {
            this.group.add(this._createBoulder(pos, '#a8a29e', 1.6 + rng() * 2.0));
          }
        } else if (theme === 'volcano') {
          const roll = rng();
          if (roll < 0.45) {
            this.group.add(this._createVolcanoSpire(pos, rng));
          } else if (roll < 0.76) {
            this.group.add(this._createLavaCrystal(pos, rng));
          } else {
            this.group.add(this._createBoulder(pos, '#292524', 1.8 + rng() * 2.4));
          }
        } else {
          const roll = rng();
          if (roll < 0.65) {
            this.group.add(this._createJungleTree(pos, rng));
          } else {
            this.group.add(this._createTempleObelisk(pos, rng));
          }
        }
      }
    }

    // Centerpieces & distant sailboats
    if (theme === 'volcano') {
      this._addVolcanoMountain(new THREE.Vector3(0, -2, -10));
    } else if (theme === 'jungle') {
      this._addJunglePyramid(new THREE.Vector3(0, -2, -14));
    } else {
      const palmPos = new THREE.Vector3(0, -0.5, 8);
      if (this._isSafePropSpot(palmPos, minClearance)) {
        this.group.add(createDetailedPalmTree(palmPos, rng, 1.8));
      }
      for (const ang of [0.3, 1.8, 3.3, 4.9]) {
        const boatPos = new THREE.Vector3(Math.cos(ang) * 420, -2.0, Math.sin(ang) * 360);
        this.group.add(this._createSailboat(boatPos, ang + 1.2));
      }
    }
  }

  _createSailboat(pos, yaw) {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.y = yaw;
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.4, 8.5),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 })
    );
    hull.position.y = 0.4;
    g.add(hull);

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.18, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#78350f' })
    );
    mast.position.y = 5.5;
    g.add(mast);

    const sail = new THREE.Mesh(
      new THREE.ConeGeometry(3.2, 7.5, 3),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.7 })
    );
    sail.position.set(0, 6.2, 0.4);
    sail.scale.set(0.15, 1, 1);
    g.add(sail);
    return g;
  }

  _createBeachUmbrella(pos, rng) {
    const g = new THREE.Group();
    g.position.copy(pos);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 4.0, 8),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0' })
    );
    pole.position.y = 2.0;
    g.add(pole);

    const colors = ['#ef4444', '#f59e0b', '#06b6d4', '#ec4899'];
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(2.7, 1.25, 10),
      new THREE.MeshStandardMaterial({ color: colors[Math.floor(rng() * colors.length)], roughness: 0.55 })
    );
    canopy.position.y = 3.9;
    canopy.castShadow = true;
    g.add(canopy);
    return g;
  }

  _createBoulder(pos, color, size) {
    const mesh = new THREE.Mesh(
      new THREE.DodecahedronGeometry(size, 1),
      new THREE.MeshStandardMaterial({ color, roughness: 0.92 })
    );
    mesh.position.copy(pos);
    mesh.position.y += size * 0.42;
    mesh.rotation.set(pos.x, pos.z, 0.4);
    mesh.castShadow = true;
    return mesh;
  }

  _createVolcanoSpire(pos, rng) {
    const h = 8 + rng() * 10;
    const mesh = new THREE.Mesh(
      new THREE.ConeGeometry(1.7 + rng() * 1.4, h, 6),
      new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.92 })
    );
    mesh.position.copy(pos);
    mesh.position.y += h * 0.45;
    mesh.castShadow = true;
    return mesh;
  }

  _createLavaCrystal(pos, rng) {
    const h = 2.8 + rng() * 2.8;
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(h * 0.55, 0),
      new THREE.MeshPhysicalMaterial({
        color: '#fb923c',
        emissive: '#ea580c',
        emissiveIntensity: 0.85,
        roughness: 0.18,
        clearcoat: 0.8,
      })
    );
    mesh.position.copy(pos);
    mesh.position.y += h * 0.52;
    mesh.scale.set(0.7, 1.6, 0.7);
    return mesh;
  }

  _createJungleTree(pos, rng) {
    const g = new THREE.Group();
    g.position.copy(pos);
    const h = 6.5 + rng() * 4.5;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.72, h, 8),
      new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.95 })
    );
    trunk.position.y = h * 0.5;
    trunk.castShadow = true;
    g.add(trunk);

    const canopyColors = ['#15803d', '#166534', '#22c55e'];
    for (let t = 0; t < 3; t++) {
      const crown = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.6 - t * 0.45, 1),
        new THREE.MeshStandardMaterial({ color: canopyColors[t], roughness: 0.82 })
      );
      crown.position.y = h + t * 1.7;
      crown.scale.set(1.2, 0.75, 1.2);
      crown.castShadow = true;
      g.add(crown);
    }
    return g;
  }

  _createTempleObelisk(pos, rng) {
    const g = new THREE.Group();
    g.position.copy(pos);
    const h = 5.5 + rng() * 3.5;
    const stone = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, h, 1.9),
      new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.9 })
    );
    stone.position.y = h * 0.5;
    stone.castShadow = true;
    g.add(stone);

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.68, 0),
      new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#eab308',
        emissiveIntensity: 0.85,
      })
    );
    gem.position.y = h + 0.85;
    g.add(gem);
    this._animatedProps.push(gem);
    return g;
  }

  _addVolcanoMountain(center) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(36, 46, 18, 1, true),
      new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.95, side: THREE.DoubleSide })
    );
    cone.position.set(center.x, 19, center.z);
    this.group.add(cone);

    const glow = new THREE.Mesh(
      new THREE.CircleGeometry(11, 16),
      new THREE.MeshBasicMaterial({ color: '#ff6a00' })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(center.x, 36, center.z);
    this.group.add(glow);
  }

  _addJunglePyramid(center) {
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.92 });
    for (let i = 0; i < 4; i++) {
      const size = 28 - i * 5.8;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(size, 4.2, size), stoneMat);
      tier.position.set(center.x, i * 4.2 + 1, center.z);
      tier.castShadow = true;
      this.group.add(tier);
    }
  }

  _buildClouds() {
    const rng = mulberry32(777);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: this.config.propTheme === 'volcano' ? '#fca5a5' : '#ffffff',
      roughness: 0.95,
      transparent: true,
      opacity: 0.85,
    });

    for (let i = 0; i < 20; i++) {
      const cluster = new THREE.Group();
      const puffs = 3 + Math.floor(rng() * 3);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(5.5 + rng() * 5.0, 1), cloudMat);
        puff.position.set((p - 1.5) * 6.5, rng() * 2.0, (rng() - 0.5) * 4.5);
        puff.scale.set(1.4, 0.65, 1.0);
        cluster.add(puff);
      }
      cluster.position.set((rng() - 0.5) * 760, 82 + rng() * 38, (rng() - 0.5) * 760);
      this.group.add(cluster);
      this._clouds.push({ mesh: cluster, speed: 2.0 + rng() * 2.8 });
    }
  }

  getFrameAtS(s) {
    const wrapped = ((s % 1) + 1) % 1;
    const idx = Math.floor(wrapped * this.sampleCount) % this.sampleCount;
    return this.frames[idx];
  }

  getRampInfoAt(s, lateralOffset) {
    const wrapped = ((s % 1) + 1) % 1;
    for (const r of this.ramps) {
      if (wrapped >= r.sStart && wrapped <= r.sEnd) {
        const halfW = (r.width || 10) * 0.5;
        if (Math.abs(lateralOffset - (r.lateral || 0)) <= halfW + 0.8) {
          const t = (wrapped - r.sStart) / Math.max(0.0001, r.sEnd - r.sStart);
          const height = r.height * Math.pow(t, 1.15);
          const rampLen = (r.sEnd - r.sStart) * this.totalLength;
          const slope = (r.height * 1.15 * Math.pow(Math.max(0.05, t), 0.15)) / Math.max(1, rampLen);
          return { onRamp: true, height, slope, nearLip: t > 0.84 };
        }
      }
    }
    return { onRamp: false, height: 0, slope: 0, nearLip: false };
  }

  isOnBoostPad(s, lateralOffset) {
    const wrapped = ((s % 1) + 1) % 1;
    const sTol = 4.2 / this.totalLength;
    for (const pad of this.boostPads) {
      let ds = Math.abs(wrapped - pad.s);
      if (ds > 0.5) ds = 1 - ds;
      if (ds <= sTol && Math.abs(lateralOffset - (pad.lateral || 0)) <= 2.9) {
        return true;
      }
    }
    return false;
  }

  getClosestFrame(worldPos, hintIndex = null) {
    const N = this.sampleCount;
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIndex !== null && hintIndex >= 0 && hintIndex < N) {
      const windowRadius = 38;
      for (let offset = -windowRadius; offset <= windowRadius; offset++) {
        const idx = (hintIndex + offset + N) % N;
        const p = this.frames[idx].pos;
        const dx = worldPos.x - p.x;
        const dz = worldPos.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    if (bestDistSq > 1800) {
      bestDistSq = Infinity;
      for (let i = 0; i < N; i++) {
        const p = this.frames[i].pos;
        const dx = worldPos.x - p.x;
        const dz = worldPos.z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }

    const frame = this.frames[bestIdx];
    const diffX = worldPos.x - frame.pos.x;
    const diffZ = worldPos.z - frame.pos.z;
    const lateralOffset = diffX * frame.right.x + diffZ * frame.right.z;

    const ramp = this.getRampInfoAt(frame.s, lateralOffset);
    const onBoostPad = this.isOnBoostPad(frame.s, lateralOffset);

    return {
      index: bestIdx,
      s: frame.s,
      center: frame.pos,
      tangent: frame.tangent,
      right: frame.right,
      up: frame.up,
      lateralOffset,
      groundY: frame.pos.y + ramp.height,
      onRamp: ramp.onRamp,
      rampSlope: ramp.slope,
      nearRampLip: ramp.nearLip,
      onBoostPad,
    };
  }

  update(dt) {
    if (this.boostTexture) {
      this.boostTexture.offset.y -= dt * 1.45;
    }
    if (this.liquidTexture) {
      this.liquidTexture.offset.x += dt * 0.035;
      this.liquidTexture.offset.y += dt * 0.025;
    }
    for (const prop of this._animatedProps) {
      prop.rotation.y += dt * 1.6;
    }
    for (const c of this._clouds) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > 440) c.mesh.position.x = -440;
    }
    for (const obs of this.obstacles) {
      if (!obs.active) {
        obs.respawnTimer -= dt;
        if (obs.respawnTimer <= 0) {
          obs.active = true;
          obs.mesh.visible = true;
        }
        continue;
      }
      if (obs.kind === 'patrol') {
        obs.phase += dt * (obs.spec.speed || 1.6);
        const offset = Math.sin(obs.phase) * (obs.spec.amp || 8);
        obs.pos.copy(obs.frame.pos).addScaledVector(obs.frame.right, offset);
        obs.mesh.position.copy(obs.pos);
        if (this.config.propTheme === 'volcano' && obs.mesh.children[0]) {
          obs.mesh.children[0].rotation.z = -Math.cos(obs.phase) * 3.0;
        }
      }
    }
  }

  dispose(scene) {
    scene.remove(this.group);
    this.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}

/**
 * Reusable detailed curved palm tree with arched frond blades & coconuts.
 */
export function createDetailedPalmTree(pos, rng = Math.random, scaleBoost = 1) {
  const g = new THREE.Group();
  g.position.copy(pos);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.58, side: THREE.DoubleSide });
  const coconutMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.8 });

  const height = (7.2 + rng() * 4.2) * scaleBoost;
  const segments = 6;
  let curY = 0;
  let curX = 0;
  const lean = (rng() - 0.5) * 2.2;
  for (let s = 0; s < segments; s++) {
    const segH = height / segments;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32 - s * 0.03, 0.44 - s * 0.03, segH + 0.14, 8),
      trunkMat
    );
    curX += lean * (0.14 + s * 0.04);
    seg.position.set(curX, curY + segH * 0.5, 0);
    seg.rotation.z = -lean * (0.06 + s * 0.02);
    seg.castShadow = true;
    g.add(seg);
    curY += segH;
  }

  // Coconut cluster
  for (let c = 0; c < 3; c++) {
    const a = (c / 3) * Math.PI * 2;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.34 * scaleBoost, 8, 8), coconutMat);
    nut.position.set(curX + Math.cos(a) * 0.42, curY - 0.2, Math.sin(a) * 0.42);
    g.add(nut);
  }

  // 7 curved arched palm fronds
  for (let f = 0; f < 7; f++) {
    const frondGroup = new THREE.Group();
    frondGroup.position.set(curX, curY, 0);
    frondGroup.rotation.y = (f / 7) * Math.PI * 2 + rng() * 0.25;

    for (let k = 0; k < 3; k++) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(1.7 * scaleBoost, 0.08, (1.15 - k * 0.22) * scaleBoost),
        leafMat
      );
      blade.position.set((0.85 + k * 1.45) * scaleBoost, 0.25 - k * k * 0.35, 0);
      blade.rotation.z = -0.18 - k * 0.26;
      blade.castShadow = true;
      frondGroup.add(blade);
    }
    g.add(frondGroup);
  }
  return g;
}
