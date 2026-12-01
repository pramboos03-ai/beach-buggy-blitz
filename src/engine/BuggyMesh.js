import * as THREE from 'three';

function createLowerBodyGeo() {
  // Side profile in (Z, Y) plane, extruded along X then centered
  const shape = new THREE.Shape();
  shape.moveTo(-1.92, 0.24);
  shape.lineTo(1.94, 0.22);
  shape.lineTo(2.04, 0.38);
  shape.lineTo(1.52, 0.58);
  shape.lineTo(0.82, 0.72);
  shape.lineTo(-0.76, 0.76);
  shape.lineTo(-1.44, 0.88);
  shape.lineTo(-1.96, 0.78);
  shape.lineTo(-1.98, 0.42);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.38,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.translate(0, 0, -0.69);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createCabinGeo() {
  const shape = new THREE.Shape();
  shape.moveTo(-1.42, 0.66);
  shape.lineTo(0.88, 0.66);
  shape.lineTo(0.24, 1.14);
  shape.lineTo(-0.56, 1.15);
  shape.lineTo(-1.42, 0.82);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.08,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.05,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.translate(0, 0, -0.54);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

const SHARED_LOWER_BODY_GEO = createLowerBodyGeo();
const SHARED_CABIN_GEO = createCabinGeo();

/**
 * High-detail 3D Sports Car / Supercar mesh builder.
 * Convention: +Z is forward (front splitter/headlights), -Z is rear (diffuser/exhaust/wing), +Y is up.
 */
export function createBuggyMesh(carSpec, isPlayer = false) {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: carSpec.bodyColor,
    roughness: 0.18,
    metalness: 0.36,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: carSpec.accentColor,
    roughness: 0.2,
    metalness: 0.4,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.38,
    metalness: 0.55,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#070d18',
    roughness: 0.06,
    metalness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.92,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.14,
    metalness: 0.94,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#141418',
    roughness: 0.78,
    metalness: 0.1,
  });

  // Soft ground shadow disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 4.35),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Main sculpted supercar lower chassis
  const lowerBody = new THREE.Mesh(SHARED_LOWER_BODY_GEO, paintMat);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  bodyGroup.add(lowerBody);

  // Tinted glass canopy + painted aerodynamic roof cap
  const cabin = new THREE.Mesh(SHARED_CABIN_GEO, glassMat);
  cabin.castShadow = true;
  bodyGroup.add(cabin);

  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.07, 0.86), paintMat);
  roofCap.position.set(0, 1.19, -0.16);
  roofCap.castShadow = true;
  bodyGroup.add(roofCap);

  // Twin racing stripes along hood, roof, and rear deck
  for (const sx of [-0.14, 0.14]) {
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 1.12), accentMat);
    hoodStripe.position.set(sx, 0.64, 1.42);
    hoodStripe.rotation.x = 0.25;
    bodyGroup.add(hoodStripe);

    const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.84), accentMat);
    roofStripe.position.set(sx, 1.23, -0.16);
    bodyGroup.add(roofStripe);
  }

  // Carbon-fiber front splitter & aggressive front intake grille (+Z)
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.07, 0.44), carbonMat);
  splitter.position.set(0, 0.2, 1.94);
  splitter.castShadow = true;
  bodyGroup.add(splitter);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.2, 0.12), carbonMat);
  grille.position.set(0, 0.34, 2.02);
  bodyGroup.add(grille);

  // Sharp swept LED DRL Headlights (+Z)
  const headLightMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#e0f2fe',
    emissiveIntensity: 1.5,
    roughness: 0.1,
  });
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.22), headLightMat);
    lamp.position.set(side * 0.62, 0.5, 1.88);
    lamp.rotation.y = side * 0.24;
    lamp.rotation.x = 0.24;
    bodyGroup.add(lamp);
  }

  // Widebody door sills / side skirts + dark side air intakes + aero mirrors
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 1.65), carbonMat);
    skirt.position.set(side * 0.86, 0.25, 0.02);
    skirt.castShadow = true;
    bodyGroup.add(skirt);

    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.36, 1.38), paintMat);
    doorPanel.position.set(side * 0.82, 0.5, 0.04);
    doorPanel.castShadow = true;
    bodyGroup.add(doorPanel);

    const sideIntake = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.48), carbonMat);
    sideIntake.position.set(side * 0.86, 0.58, -0.58);
    bodyGroup.add(sideIntake);

    // Side mirror stalk + housing
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.14), carbonMat);
    mirror.position.set(side * 0.78, 0.84, 0.42);
    mirror.rotation.y = -side * 0.2;
    bodyGroup.add(mirror);
  }

  // Widebody sculpted fender flares arching cleanly above each wheel
  const archConfigs = [
    { x: 0.88, z: 1.28, r: 0.45, w: 0.28 },
    { x: -0.88, z: 1.28, r: 0.45, w: 0.28 },
    { x: 0.92, z: -1.24, r: 0.49, w: 0.34 },
    { x: -0.92, z: -1.24, r: 0.49, w: 0.34 },
  ];
  for (const ac of archConfigs) {
    const archGeo = new THREE.TorusGeometry(ac.r, 0.11, 8, 14, Math.PI * 0.92);
    archGeo.rotateY(Math.PI / 2);
    const arch = new THREE.Mesh(archGeo, paintMat);
    arch.position.set(ac.x, 0.38, ac.z);
    arch.rotation.x = -0.06;
    arch.scale.set(ac.w / 0.22, 1.05, 1.05);
    arch.castShadow = true;
    bodyGroup.add(arch);
  }

  // Rear slatted engine louvers (-Z) with metallic V10 detail underneath
  const engineGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.12, 0.68),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.2 })
  );
  engineGlow.position.set(0, 0.82, -1.35);
  bodyGroup.add(engineGlow);

  for (let i = 0; i < 4; i++) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.04, 0.12), carbonMat);
    louver.position.set(0, 0.91 - i * 0.025, -1.06 - i * 0.18);
    louver.rotation.x = -0.18;
    bodyGroup.add(louver);
  }

  // Full-width glowing LED taillight bar + corner blades (-Z)
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: '#ff1e1e',
    emissive: '#ef4444',
    emissiveIntensity: 0.95,
    roughness: 0.15,
  });
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 0.08), tailLightMat);
  tailBar.position.set(0, 0.68, -2.01);
  bodyGroup.add(tailBar);

  for (const side of [-0.72, 0.72]) {
    const tailCorner = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.1), tailLightMat);
    tailCorner.position.set(side, 0.66, -1.99);
    bodyGroup.add(tailCorner);
  }

  // Multi-fin carbon rear diffuser (-Z)
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.22, 0.26), carbonMat);
  diffuser.position.set(0, 0.3, -1.96);
  bodyGroup.add(diffuser);
  for (const fx of [-0.52, -0.18, 0.18, 0.52]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.32), carbonMat);
    fin.position.set(fx, 0.29, -1.98);
    bodyGroup.add(fin);
  }

  // Rear Spoiler Variants
  const spoilerStyle = carSpec.spoilerStyle || 'wing';
  if (spoilerStyle === 'ducktail') {
    const duck = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.2, 0.28), accentMat);
    duck.position.set(0, 0.92, -1.86);
    duck.rotation.x = 0.45;
    duck.castShadow = true;
    bodyGroup.add(duck);
  } else {
    for (const side of [-0.52, 0.52]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.22), carbonMat);
      strut.position.set(side, 1.0, -1.78);
      strut.rotation.x = 0.2;
      bodyGroup.add(strut);
    }
    const wingWidth = spoilerStyle === 'gt' ? 1.98 : 1.74;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(wingWidth, 0.06, 0.34), carbonMat);
    wing.position.set(0, 1.18, -1.86);
    wing.rotation.x = -0.12;
    wing.castShadow = true;
    bodyGroup.add(wing);

    const wingAccent = new THREE.Mesh(new THREE.BoxGeometry(wingWidth * 0.96, 0.025, 0.08), accentMat);
    wingAccent.position.set(0, 1.21, -1.98);
    bodyGroup.add(wingAccent);

    for (const side of [-1, 1]) {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.42), paintMat);
      endplate.position.set(side * (wingWidth * 0.5), 1.16, -1.86);
      bodyGroup.add(endplate);
    }
    if (spoilerStyle === 'twin') {
      const upperWing = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.05, 0.24), paintMat);
      upperWing.position.set(0, 1.32, -1.9);
      upperWing.rotation.x = -0.16;
      bodyGroup.add(upperWing);
    }
  }

  // Quad chrome exhausts + dual-layer nitro flame cones (-Z)
  const outerFlames = [];
  const innerFlames = [];
  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: '#ff7b00',
    transparent: true,
    opacity: 0.88,
  });
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.96,
  });

  for (const ex of [-0.46, -0.3, 0.3, 0.46]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.26, 12), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, 0.35, -2.02);
    bodyGroup.add(pipe);
  }

  for (const fx of [-0.38, 0.38]) {
    const fOuter = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.95, 10), outerFlameMat);
    fOuter.rotation.x = -Math.PI / 2;
    fOuter.position.set(fx, 0.35, -2.55);
    fOuter.visible = false;
    bodyGroup.add(fOuter);
    outerFlames.push(fOuter);

    const fInner = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.58, 10), innerFlameMat);
    fInner.rotation.x = -Math.PI / 2;
    fInner.position.set(fx, 0.35, -2.38);
    fInner.visible = false;
    bodyGroup.add(fInner);
    innerFlames.push(fInner);
  }

  // 4 Low-Profile Sport Wheels + Alloy Rims + Brake Calipers
  const wScale = carSpec.wheelScale || 1.0;
  const wheelRadius = 0.38 * wScale;
  const frontWidth = 0.31;
  const rearWidth = 0.37;

  const wheelConfigs = [
    { x: 0.88, z: 1.28, front: true, w: frontWidth },
    { x: -0.88, z: 1.28, front: true, w: frontWidth },
    { x: 0.92, z: -1.24, front: false, w: rearWidth },
    { x: -0.92, z: -1.24, front: false, w: rearWidth },
  ];

  const wheels = [];
  const frontPivots = [];
  const caliperMat = new THREE.MeshStandardMaterial({
    color: carSpec.accentColor || '#ef4444',
    roughness: 0.3,
    metalness: 0.5,
  });

  for (const wc of wheelConfigs) {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, wheelRadius, wc.z);

    // Non-spinning brake caliper
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.14), caliperMat);
    caliper.position.set(Math.sign(wc.x) * -0.02, 0.08, -0.14);
    pivot.add(caliper);

    const spinGroup = new THREE.Group();
    const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wc.w, 24);
    tireGeo.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    spinGroup.add(tire);

    const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.72, wheelRadius * 0.72, wc.w + 0.03, 20);
    rimGeo.rotateZ(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    spinGroup.add(rim);

    // 5 sleek alloy spokes
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(wc.w + 0.045, wheelRadius * 1.25, 0.055),
        carbonMat
      );
      spoke.rotation.x = (s / 5) * Math.PI;
      spinGroup.add(spoke);
    }

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, wc.w + 0.055, 10),
      caliperMat
    );
    cap.rotation.z = Math.PI / 2;
    spinGroup.add(cap);

    pivot.add(spinGroup);
    root.add(pivot);
    wheels.push(spinGroup);
    if (wc.front) frontPivots.push(pivot);
  }

  // Energy Shield bubble
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.45, 24, 18),
    new THREE.MeshPhysicalMaterial({
      color: '#22d3ee',
      emissive: '#06b6d4',
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.25,
      roughness: 0.1,
      depthWrite: false,
    })
  );
  shieldMesh.position.y = 0.88;
  shieldMesh.visible = false;
  root.add(shieldMesh);

  const shieldRing = new THREE.Mesh(
    new THREE.SphereGeometry(2.48, 14, 10),
    new THREE.MeshBasicMaterial({
      color: '#67e8f9',
      transparent: true,
      opacity: 0.4,
      wireframe: true,
      depthWrite: false,
    })
  );
  shieldMesh.add(shieldRing);

  // Player diamond beacon
  if (isPlayer) {
    const marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshBasicMaterial({ color: '#ffcf33' })
    );
    marker.position.set(0, 1.88, -0.15);
    marker.scale.set(0.8, 1.35, 0.8);
    bodyGroup.add(marker);
  }

  let wheelSpin = 0;

  function updateVisuals(dt, state) {
    const {
      speed = 0,
      steerAngle = 0,
      driftYaw = 0,
      isBoosting = false,
      isBraking = false,
      hasShield = false,
      spinoutAngle = 0,
      pitch = 0,
      roll = 0,
      airborne = false,
    } = state;

    wheelSpin += (speed / Math.max(0.25, wheelRadius)) * dt;
    for (const w of wheels) {
      w.rotation.x = wheelSpin;
    }

    for (const fp of frontPivots) {
      fp.rotation.y = steerAngle * 0.56;
    }

    root.rotation.y = state.heading + driftYaw + spinoutAngle;

    bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, pitch, 1 - Math.exp(-10 * dt));
    bodyGroup.rotation.z = THREE.MathUtils.lerp(bodyGroup.rotation.z, roll, 1 - Math.exp(-10 * dt));

    tailLightMat.emissiveIntensity = isBraking ? 3.2 : 0.95;

    for (let i = 0; i < outerFlames.length; i++) {
      outerFlames[i].visible = isBoosting;
      innerFlames[i].visible = isBoosting;
      if (isBoosting) {
        const flicker = 0.85 + Math.random() * 0.65;
        outerFlames[i].scale.set(1, flicker, 1);
        innerFlames[i].scale.set(1, flicker * 0.95, 1);
      }
    }

    shieldMesh.visible = hasShield;
    if (hasShield) {
      shieldMesh.rotation.y += dt * 1.9;
      const pulse = 1 + Math.sin(performance.now() * 0.008) * 0.035;
      shieldMesh.scale.setScalar(pulse);
    }

    shadow.visible = !airborne || state.heightAboveGround < 6;
    const sScale = Math.max(0.45, 1 - (state.heightAboveGround || 0) * 0.08);
    shadow.scale.setScalar(sScale);
  }

  function dispose() {
    root.traverse((obj) => {
      if (obj.geometry && obj.geometry !== SHARED_LOWER_BODY_GEO && obj.geometry !== SHARED_CABIN_GEO) {
        obj.geometry.dispose();
      }
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  return {
    root,
    bodyGroup,
    updateVisuals,
    dispose,
  };
}
