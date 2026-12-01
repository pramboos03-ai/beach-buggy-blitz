import * as THREE from 'three';
import { CARS, AI_ROSTER } from './config/cars.js';
import { TRACKS, getTrackById } from './config/tracks.js';
import { AudioManager } from './engine/AudioManager.js';
import { InputManager } from './engine/InputManager.js';
import { TrackBuilder, createDetailedPalmTree } from './engine/TrackBuilder.js';
import { createBuggyMesh } from './engine/BuggyMesh.js';
import { ParticleSystem } from './engine/ParticleSystem.js';
import { Racer } from './engine/Racer.js';
import { AIController } from './engine/AIController.js';
import { PowerUpManager } from './engine/PowerUpManager.js';
import { HUD } from './engine/HUD.js';

const isTouchDevice =
  'ontouchstart' in window ||
  navigator.maxTouchPoints > 0 ||
  window.matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('is-touch', isTouchDevice);

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouchDevice ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const pmremGenerator = new THREE.PMREMGenerator(renderer);
pmremGenerator.compileEquirectangularShader();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.4, 1600);

function handleResize() {
  const w = window.innerWidth;
  const h = Math.max(1, window.innerHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouchDevice ? 1.5 : 2));
  renderer.setSize(w, h);
}

window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => {
  setTimeout(handleResize, 150);
});
document.addEventListener('touchend', () => audio.unlock(), { once: true, passive: true });

const audio = new AudioManager();
const input = new InputManager();
const hud = new HUD();

input.setInteractCallback(() => audio.unlock());
input.bindTouchControls(document.getElementById('touch-controls'));

// Game state
let mode = 'menu'; // 'menu' | 'countdown' | 'racing' | 'paused' | 'finished'
let selectedTrackId = TRACKS[0].id;
let selectedCarId = CARS[0].id;

// Lighting, sky & environment reflections
let hemiLight = null;
let sunLight = null;
let rimLight = null;
let skyDome = null;
let sunOrb = null;
let envRenderTarget = null;

// Menu showcase objects
let menuGroup = null;
let menuBuggy = null;
let menuTorches = [];

// Active race objects
let activeTrack = null;
let particles = null;
let powerUpMgr = null;
let racers = [];
let player = null;
let aiControllers = [];
let raceTime = 0;
let countdownTimer = 0;
let lastCountdownInt = 0;
let cameraMode = 1; // 0=close, 1=normal, 2=far
let cameraShake = 0;
let camRollSmooth = 0;
const camPosSmooth = new THREE.Vector3(0, 8, -16);
const camTargetSmooth = new THREE.Vector3(0, 2, 0);

// UI elements
const menuOverlay = document.getElementById('menu-overlay');
const trackCardsEl = document.getElementById('track-cards');
const carCardsEl = document.getElementById('car-cards');
const selectedCarTitle = document.getElementById('selected-car-title');
const selectedCarTagline = document.getElementById('selected-car-tagline');
const menuMuteBtn = document.getElementById('menu-mute-btn');
const hudMuteBtn = document.getElementById('hud-mute-btn');
const speedLinesEl = document.getElementById('speed-lines');

function createEquirectSkyTexture(topColor, bottomColor, groundColor, sunColor) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Vertical sky + ground bounce gradient for realistic PBR reflections
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, topColor);
  grad.addColorStop(0.45, bottomColor);
  grad.addColorStop(0.54, '#fff8e7');
  grad.addColorStop(0.62, groundColor);
  grad.addColorStop(1.0, groundColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Bright sun highlight in reflection map
  const sunGrad = ctx.createRadialGradient(340, 72, 4, 340, 72, 68);
  sunGrad.addColorStop(0, '#ffffff');
  sunGrad.addColorStop(0.3, sunColor);
  sunGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(340, 72, 68, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function setupEnvironment(trackCfg) {
  if (hemiLight) scene.remove(hemiLight);
  if (sunLight) {
    scene.remove(sunLight.target);
    scene.remove(sunLight);
  }
  if (rimLight) scene.remove(rimLight);
  if (skyDome) {
    scene.remove(skyDome);
    skyDome.geometry.dispose();
    skyDome.material.map.dispose();
    skyDome.material.dispose();
  }
  if (sunOrb) {
    scene.remove(sunOrb);
    sunOrb.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }
  if (envRenderTarget) {
    envRenderTarget.dispose();
    envRenderTarget = null;
  }

  scene.fog = new THREE.FogExp2(trackCfg.fogColor, trackCfg.fogDensity);

  const envTex = createEquirectSkyTexture(
    trackCfg.skyTop,
    trackCfg.skyBottom,
    trackCfg.surroundColor,
    trackCfg.sunColor
  );
  envRenderTarget = pmremGenerator.fromEquirectangular(envTex);
  scene.environment = envRenderTarget.texture;
  scene.environmentIntensity = 0.85;

  skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(1050, 32, 20),
    new THREE.MeshBasicMaterial({
      map: envTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    })
  );
  scene.add(skyDome);

  // Visible 3D Sun disc + soft halo
  sunOrb = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.SphereGeometry(18, 16, 12),
    new THREE.MeshBasicMaterial({ color: '#fffbeb', fog: false })
  );
  sunOrb.add(disc);
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(32, 16, 12),
    new THREE.MeshBasicMaterial({
      color: trackCfg.sunColor,
      transparent: true,
      opacity: 0.28,
      fog: false,
      depthWrite: false,
    })
  );
  sunOrb.add(halo);
  sunOrb.position.set(170, 145, -210);
  scene.add(sunOrb);

  hemiLight = new THREE.HemisphereLight(trackCfg.ambientColor, '#3b2f2f', 0.9);
  scene.add(hemiLight);

  sunLight = new THREE.DirectionalLight(trackCfg.sunColor, 2.2);
  sunLight.position.set(60, 110, 45);
  sunLight.castShadow = true;
  const shadowRes = isTouchDevice ? 1024 : 2048;
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 260;
  const d = 85;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0004;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Opposite fill/rim directional light for rich 3D silhouettes
  rimLight = new THREE.DirectionalLight(trackCfg.ambientColor, 0.72);
  rimLight.position.set(-70, 40, -60);
  scene.add(rimLight);
}

function clearMenuShowcase() {
  if (!menuGroup) return;
  scene.remove(menuGroup);
  menuGroup.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
      else o.material.dispose();
    }
  });
  menuGroup = null;
  menuBuggy = null;
  menuTorches = [];
}

function clearRaceObjects() {
  for (const r of racers) {
    scene.remove(r.mesh);
    r.meshController.dispose();
  }
  racers = [];
  player = null;
  aiControllers = [];

  if (powerUpMgr) {
    powerUpMgr.dispose();
    powerUpMgr = null;
  }
  if (particles) {
    particles.dispose();
    particles = null;
  }
  if (activeTrack) {
    activeTrack.dispose(scene);
    activeTrack = null;
  }
}

function enterMenu() {
  clearRaceObjects();
  clearMenuShowcase();
  audio.updateEngine(false, 0, false, false);
  if (speedLinesEl) speedLinesEl.classList.remove('active');

  mode = 'menu';
  hud.setVisible(false);
  hud.setPaused(false);
  hud.hideFinish();
  hud.setCountdown(null);
  menuOverlay.classList.remove('hidden');

  const trackCfg = getTrackById(selectedTrackId);
  setupEnvironment(trackCfg);

  menuGroup = new THREE.Group();
  scene.add(menuGroup);

  // Shimmering sea / ground backdrop
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(150, 48),
    new THREE.MeshPhysicalMaterial({
      color: trackCfg.surroundColor,
      roughness: 0.18,
      metalness: 0.25,
      clearcoat: 0.65,
    })
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.55;
  menuGroup.add(sea);

  // Tiered sandy/stone island cove + glowing turntable
  const islandBase = new THREE.Mesh(
    new THREE.CylinderGeometry(8.5, 11.5, 0.7, 36),
    new THREE.MeshStandardMaterial({ color: trackCfg.shoulderColor, roughness: 0.88 })
  );
  islandBase.position.y = -0.52;
  islandBase.receiveShadow = true;
  menuGroup.add(islandBase);

  const podium = new THREE.Mesh(
    new THREE.CylinderGeometry(3.6, 4.2, 0.55, 40),
    new THREE.MeshStandardMaterial({ color: trackCfg.roadBaseColor, roughness: 0.65 })
  );
  podium.position.y = -0.2;
  podium.receiveShadow = true;
  menuGroup.add(podium);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(3.75, 0.12, 12, 48),
    new THREE.MeshStandardMaterial({ color: '#ffcf33', emissive: '#f59e0b', emissiveIntensity: 0.6 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.08;
  menuGroup.add(rim);

  // Flanking curved palm trees & flickering tiki torches
  menuGroup.add(createDetailedPalmTree(new THREE.Vector3(-5.8, -0.2, -4.6), Math.random, 0.82));
  menuGroup.add(createDetailedPalmTree(new THREE.Vector3(5.6, -0.2, -5.2), Math.random, 0.74));

  menuTorches = [];
  for (const tx of [-4.4, 4.4]) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.13, 2.3, 8),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 })
    );
    pole.position.set(tx, 0.9, -2.1);
    menuGroup.add(pole);

    const flame = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshBasicMaterial({ color: '#ff9500' })
    );
    flame.position.set(tx, 2.2, -2.1);
    menuGroup.add(flame);
    menuTorches.push(flame);
  }

  refreshMenuBuggy();

  const isPortrait = camera.aspect < 1;
  camera.fov = isPortrait ? 60 : 50;
  camera.updateProjectionMatrix();
  if (isPortrait) {
    camera.position.set(5.2, 3.0, 8.4);
    camera.lookAt(0, -0.9, 0);
  } else {
    camera.position.set(4.6, 2.55, 6.4);
    camera.lookAt(0, 0.95, 0);
  }
}

function refreshMenuBuggy() {
  if (!menuGroup) return;
  if (menuBuggy) {
    menuGroup.remove(menuBuggy.root);
    menuBuggy.dispose();
  }
  const carSpec = CARS.find((c) => c.id === selectedCarId) || CARS[0];
  menuBuggy = createBuggyMesh(carSpec, false);
  menuBuggy.root.position.set(0, 0.08, 0);
  menuBuggy.root.rotation.y = Math.PI * 0.22;
  menuGroup.add(menuBuggy.root);

  selectedCarTitle.textContent = carSpec.name;
  selectedCarTagline.textContent = carSpec.tagline;
}

function startRace() {
  audio.unlock();
  clearMenuShowcase();
  clearRaceObjects();
  input.clearPendingActions();
  if (speedLinesEl) speedLinesEl.classList.remove('active');

  menuOverlay.classList.add('hidden');
  hud.hideFinish();
  hud.setPaused(false);
  hud.setVisible(true);

  const trackCfg = getTrackById(selectedTrackId);
  setupEnvironment(trackCfg);

  activeTrack = new TrackBuilder(trackCfg, 750);
  activeTrack.build(scene);
  hud.setTrackMinimap(activeTrack);

  particles = new ParticleSystem(scene, 300);
  powerUpMgr = new PowerUpManager(scene, activeTrack, particles, audio);

  const playerCar = CARS.find((c) => c.id === selectedCarId) || CARS[0];

  const gridSlots = [
    { distBehind: 28, lat: 5.6, isPlayer: true },
    { distBehind: 28, lat: -5.6, isPlayer: false },
    { distBehind: 20, lat: 5.6, isPlayer: false },
    { distBehind: 20, lat: -5.6, isPlayer: false },
    { distBehind: 12, lat: 5.6, isPlayer: false },
    { distBehind: 12, lat: -5.6, isPlayer: false },
  ];

  let aiIdx = 0;
  for (let i = 0; i < gridSlots.length; i++) {
    const slot = gridSlots[i];
    const spawnS = 1 - slot.distBehind / activeTrack.totalLength;

    let carSpec;
    let name;
    if (slot.isPlayer) {
      carSpec = playerCar;
      name = 'Kamu';
    } else {
      const ai = AI_ROSTER[aiIdx];
      carSpec = {
        ...ai,
        id: `ai-${aiIdx}`,
        stats: {
          maxSpeed: 52.5 + (aiIdx % 3) * 1.6,
          accel: 32,
          handling: 2.55,
          driftBoost: 1.0,
          offroadGrip: 0.8,
        },
      };
      name = ai.name;
      aiIdx++;
    }

    const meshController = createBuggyMesh(carSpec, slot.isPlayer);
    scene.add(meshController.root);

    const racer = new Racer({
      id: slot.isPlayer ? 'player' : `ai-${aiIdx}`,
      name,
      isPlayer: slot.isPlayer,
      carSpec,
      meshController,
      track: activeTrack,
      spawnS,
      spawnLateral: slot.lat,
    });

    racers.push(racer);
    if (slot.isPlayer) {
      player = racer;
    } else {
      aiControllers.push(new AIController(racer, (aiIdx - 2) * 0.8));
    }
  }

  const fx = Math.sin(player.heading);
  const fz = Math.cos(player.heading);
  camPosSmooth.set(player.pos.x - fx * 11, player.pos.y + 4.8, player.pos.z - fz * 11);
  camTargetSmooth.set(player.pos.x + fx * 6, player.pos.y + 1.5, player.pos.z + fz * 6);
  camera.position.copy(camPosSmooth);
  camera.lookAt(camTargetSmooth);

  raceTime = 0;
  countdownTimer = 3.2;
  lastCountdownInt = 4;
  camRollSmooth = 0;
  mode = 'countdown';
  hud.setCountdown('3', false);
  activeTrack.setStartLights(3);
  audio.playCountdown(false);
}

function updateMuteUI() {
  const label = audio.muted ? 'Suara Mati' : 'Suara Aktif';
  const icon = audio.muted ? '🔇' : '🔊';
  menuMuteBtn.querySelector('.mute-icon').textContent = icon;
  menuMuteBtn.querySelector('.mute-label').textContent = label;
  hudMuteBtn.textContent = icon;
}

function renderMenuCards() {
  trackCardsEl.innerHTML = '';
  for (const t of TRACKS) {
    const btn = document.createElement('button');
    btn.className = `track-card${t.id === selectedTrackId ? ' active' : ''}`;
    btn.dataset.trackId = t.id;
    btn.innerHTML = `
      <div class="track-card-left">
        <div class="track-emoji">${t.emoji}</div>
        <div>
          <div class="track-title">${t.name}</div>
          <div class="track-desc">${t.description}</div>
        </div>
      </div>
      <span class="track-diff">${t.difficulty}</span>
    `;
    btn.addEventListener('click', () => {
      audio.unlock();
      selectedTrackId = t.id;
      renderMenuCards();
      enterMenu();
    });
    trackCardsEl.appendChild(btn);
  }

  carCardsEl.innerHTML = '';
  for (const c of CARS) {
    const btn = document.createElement('button');
    btn.className = `car-card${c.id === selectedCarId ? ' active' : ''}`;
    btn.dataset.carId = c.id;
    const pips = (n) => Array.from({ length: 5 }, (_, idx) => `<span class="stat-pip${idx < n ? ' filled' : ''}"></span>`).join('');
    btn.innerHTML = `
      <div class="car-card-head">
        <span class="car-swatch" style="background:${c.bodyColor}"></span>
        <span class="car-name">${c.name}</span>
      </div>
      <div class="stat-row"><span>Speed</span><div class="stat-pips">${pips(c.ratings.speed)}</div></div>
      <div class="stat-row"><span>Accel</span><div class="stat-pips">${pips(c.ratings.accel)}</div></div>
      <div class="stat-row"><span>Drift</span><div class="stat-pips">${pips(c.ratings.handling)}</div></div>
    `;
    btn.addEventListener('click', () => {
      audio.unlock();
      selectedCarId = c.id;
      renderMenuCards();
      refreshMenuBuggy();
    });
    carCardsEl.appendChild(btn);
  }
}

// Button listeners
document.getElementById('start-race-btn').addEventListener('click', startRace);
menuMuteBtn.addEventListener('click', () => {
  audio.unlock();
  audio.toggleMute();
  updateMuteUI();
});
hudMuteBtn.addEventListener('click', () => {
  audio.unlock();
  audio.toggleMute();
  updateMuteUI();
});
document.getElementById('hud-reset-btn').addEventListener('click', () => {
  if (mode === 'racing' && player) {
    player.resetToTrack();
    hud.showToast('MOBIL DIRESET!', 1.2);
  }
});
document.getElementById('powerup-slot').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (mode === 'racing') {
    input.triggerAction('useItem');
  }
});
const autoGasBtn = document.getElementById('touch-autogas-btn');
if (autoGasBtn) {
  autoGasBtn.addEventListener('click', () => {
    audio.unlock();
    const on = input.toggleAutoGas();
    autoGasBtn.classList.toggle('active', on);
    hud.showToast(on ? '⚡ AUTO GAS AKTIF' : 'AUTO GAS MATI', 1.1);
  });
}
document.getElementById('hud-cam-btn').addEventListener('click', () => {
  cameraMode = (cameraMode + 1) % 3;
  hud.showToast(['KAMERA DEKAT', 'KAMERA ARCADE', 'KAMERA LEBAR'][cameraMode], 1.1);
});
document.getElementById('hud-pause-btn').addEventListener('click', togglePause);
document.getElementById('resume-btn').addEventListener('click', togglePause);
document.getElementById('restart-pause-btn').addEventListener('click', startRace);
document.getElementById('quit-menu-btn').addEventListener('click', enterMenu);
document.getElementById('race-again-btn').addEventListener('click', startRace);
document.getElementById('back-garage-btn').addEventListener('click', enterMenu);

function togglePause() {
  if (mode === 'racing') {
    mode = 'paused';
    hud.setPaused(true);
    audio.updateEngine(false, 0, false, false);
  } else if (mode === 'paused') {
    mode = 'racing';
    hud.setPaused(false);
  }
}

function resolveCarCollisions() {
  const minDist = 2.55;
  const minDistSq = minDist * minDist;

  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      const dx = b.pos.x - a.pos.x;
      const dz = b.pos.z - a.pos.z;
      const dy = Math.abs(b.pos.y - a.pos.y);
      if (dy > 2.2) continue;

      const dSq = dx * dx + dz * dz;
      if (dSq > 0.0001 && dSq < minDistSq) {
        const dist = Math.sqrt(dSq);
        const overlap = (minDist - dist) * 0.5;
        const nx = dx / dist;
        const nz = dz / dist;

        a.pos.x -= nx * overlap;
        a.pos.z -= nz * overlap;
        b.pos.x += nx * overlap;
        b.pos.z += nz * overlap;

        if (a.isPlayer || b.isPlayer) {
          audio.playBump();
          cameraShake = Math.max(cameraShake, 0.16);
        }
      }
    }
  }
}

function resolveObstacleCollisions(dt) {
  if (!activeTrack || !activeTrack.obstacles) return;

  for (const r of racers) {
    if (r._obsCooldown > 0) r._obsCooldown -= dt;
    if (r.finished) continue;

    for (const obs of activeTrack.obstacles) {
      if (!obs.active) continue;
      const dx = r.pos.x - obs.pos.x;
      const dz = r.pos.z - obs.pos.z;
      const dy = Math.abs(r.pos.y - obs.pos.y);

      if (obs.kind === 'slow') {
        if (dy < 1.2 && dx * dx + dz * dz < obs.radius * obs.radius) {
          if (r.boostTimer <= 0 && r.shieldTimer <= 0 && Math.abs(r.speed) > 12) {
            r.speed *= Math.exp(-2.8 * dt);
            if (Math.random() < 0.35 && particles) {
              particles.emit({
                x: r.pos.x + (Math.random() - 0.5) * 1.4,
                y: r.pos.y + 0.3,
                z: r.pos.z + (Math.random() - 0.5) * 1.4,
                vx: (Math.random() - 0.5) * 4,
                vy: 2 + Math.random() * 2,
                vz: (Math.random() - 0.5) * 4,
                color: 0x713f12,
                life: 0.35,
                gravity: -10,
                startScale: 0.85,
                endScale: 0.15,
              });
            }
          }
        }
        continue;
      }

      const hitRadius = obs.radius + 1.35;
      if (dy < 3.2 && dx * dx + dz * dz < hitRadius * hitRadius) {
        if (r._obsCooldown > 0) continue;
        r._obsCooldown = 0.65;

        const hasArmor = r.shieldTimer > 0 || r.boostTimer > 0;
        if (obs.kind === 'crate' || hasArmor) {
          if (obs.kind === 'crate') {
            obs.active = false;
            obs.respawnTimer = 6.0;
            obs.mesh.visible = false;
          }
          if (particles) particles.emitExplosion(obs.pos.x, obs.pos.y + 1.0, obs.pos.z, 18);
          if (r.isPlayer) {
            audio.playExplosion();
            cameraShake = Math.max(cameraShake, 0.28);
            hud.showToast(hasArmor ? '💥 RINTANGAN HANCUR!' : '📦 PETI HANCUR!', 1.2);
          }
          if (!hasArmor) {
            r.speed *= 0.72;
          }
        } else {
          // Solid rock / pillar / patrol hazard
          const dist = Math.max(0.1, Math.hypot(dx, dz));
          const nx = dx / dist;
          const nz = dz / dist;
          r.pos.x = obs.pos.x + nx * (hitRadius + 0.2);
          r.pos.z = obs.pos.z + nz * (hitRadius + 0.2);
          r.speed *= 0.42;
          r.vy = Math.max(r.vy, 4.0);
          if (particles) particles.emitExplosion(obs.pos.x, obs.pos.y + 1.0, obs.pos.z, 12);
          if (r.isPlayer) {
            audio.playBump();
            cameraShake = Math.max(cameraShake, 0.42);
            hud.showToast('⚠️ MENABRAK RINTANGAN!', 1.3);
          }
        }
      }
    }
  }
}

function updateChaseCamera(dt) {
  if (!player) return;

  const presets = [
    { dist: 7.5, height: 3.4, lookAhead: 9 },
    { dist: 10.6, height: 4.5, lookAhead: 12 },
    { dist: 14.5, height: 6.2, lookAhead: 15 },
  ];
  const cfg = presets[cameraMode];
  const isPortrait = camera.aspect < 1;
  const distScale = isPortrait ? 1.18 : 1.0;

  const fx = Math.sin(player.heading);
  const fz = Math.cos(player.heading);

  const desiredPos = new THREE.Vector3(
    player.pos.x - fx * cfg.dist * distScale,
    player.pos.y + cfg.height * (isPortrait ? 1.1 : 1.0),
    player.pos.z - fz * cfg.dist * distScale
  );
  const desiredTarget = new THREE.Vector3(
    player.pos.x + fx * cfg.lookAhead,
    player.pos.y + 1.45,
    player.pos.z + fz * cfg.lookAhead
  );

  camPosSmooth.lerp(desiredPos, 1 - Math.exp(-9.5 * dt));
  camTargetSmooth.lerp(desiredTarget, 1 - Math.exp(-13 * dt));

  camera.position.copy(camPosSmooth);
  if (cameraShake > 0) {
    cameraShake = Math.max(0, cameraShake - dt * 1.8);
    camera.position.x += (Math.random() - 0.5) * cameraShake;
    camera.position.y += (Math.random() - 0.5) * cameraShake * 0.8;
  }
  camera.lookAt(camTargetSmooth);

  // Subtle arcade horizon bank when cornering
  const targetRoll = -player.steerAngle * Math.min(1, Math.abs(player.speed) / 40) * 0.045;
  camRollSmooth = THREE.MathUtils.lerp(camRollSmooth, targetRoll, 1 - Math.exp(-8 * dt));
  camera.rotation.z += camRollSmooth;

  // Dynamic FOV kick & portrait compensation
  const isBoosting = player.boostTimer > 0;
  const portraitBaseFov = isPortrait ? Math.min(86, 62 / Math.pow(Math.max(0.4, camera.aspect), 0.34)) : 62;
  const targetFov = isBoosting ? portraitBaseFov + 12 : portraitBaseFov + Math.min(5, Math.abs(player.speed) * 0.08);
  camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-7 * dt));
  camera.updateProjectionMatrix();

  if (speedLinesEl) {
    speedLinesEl.classList.toggle('active', isBoosting && mode === 'racing');
  }

  // Keep sun shadow frustum, skyDome, and sunOrb centered relative to player
  if (sunLight) {
    sunLight.position.set(player.pos.x + 55, player.pos.y + 95, player.pos.z + 45);
    sunLight.target.position.copy(player.pos);
    sunLight.target.updateMatrixWorld();
  }
  if (skyDome) skyDome.position.copy(player.pos);
  if (sunOrb) sunOrb.position.set(player.pos.x + 320, player.pos.y + 260, player.pos.z - 390);
}

// Main animation loop
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = (now - lastTime) * 0.001;
  lastTime = now;
  const dt = Math.min(rawDt, 0.05);

  if (input.consumeAction('mute')) {
    audio.toggleMute();
    updateMuteUI();
  }

  if (mode === 'menu') {
    const t = now * 0.001;
    if (menuBuggy) {
      menuBuggy.root.rotation.y += dt * 0.65;
      menuBuggy.updateVisuals(dt, {
        heading: menuBuggy.root.rotation.y,
        speed: 8,
        steerAngle: Math.sin(t * 1.4) * 0.35,
        driftYaw: 0,
        isBoosting: false,
        isBraking: false,
        hasShield: false,
        spinoutAngle: 0,
        pitch: 0,
        roll: 0,
        airborne: false,
        heightAboveGround: 0,
      });
    }
    for (const flame of menuTorches) {
      flame.scale.setScalar(0.85 + Math.sin(t * 14 + flame.position.x) * 0.2);
      flame.rotation.y += dt * 3;
    }
    if (camera.aspect < 1) {
      camera.fov = 60;
      camera.updateProjectionMatrix();
      camera.position.set(5.2 + Math.sin(t * 0.5) * 0.3, 3.0 + Math.cos(t * 0.4) * 0.14, 8.4);
      camera.lookAt(0, -0.9, 0);
    } else {
      camera.fov = 50;
      camera.updateProjectionMatrix();
      camera.position.set(4.6 + Math.sin(t * 0.5) * 0.35, 2.55 + Math.cos(t * 0.4) * 0.14, 6.4);
      camera.lookAt(0, 0.95, 0);
    }
    renderer.render(scene, camera);
    return;
  }

  if (input.consumeAction('pause')) {
    togglePause();
  }

  if (mode === 'paused') {
    renderer.render(scene, camera);
    return;
  }

  if (input.consumeAction('camera')) {
    cameraMode = (cameraMode + 1) % 3;
    hud.showToast(['KAMERA DEKAT', 'KAMERA ARCADE', 'KAMERA LEBAR'][cameraMode], 1.1);
  }

  // Countdown phase
  if (mode === 'countdown') {
    countdownTimer -= dt;
    const ceilSec = Math.ceil(countdownTimer);
    if (ceilSec < lastCountdownInt && ceilSec >= 1) {
      lastCountdownInt = ceilSec;
      hud.setCountdown(String(ceilSec), false);
      activeTrack.setStartLights(ceilSec);
      audio.playCountdown(false);
    }
    if (countdownTimer <= 0) {
      mode = 'racing';
      hud.setCountdown('GO!', true);
      activeTrack.setStartLights('go');
      audio.playCountdown(true);
      setTimeout(() => {
        if (mode === 'racing') hud.setCountdown(null);
      }, 750);
    }
  }

  const canMove = mode === 'racing' || mode === 'finished';
  if (mode === 'racing') {
    raceTime += dt;
  }

  if (mode === 'racing' && input.consumeAction('reset') && player) {
    player.resetToTrack();
    hud.showToast('MOBIL DIRESET!', 1.2);
  }

  if (mode === 'racing' && input.consumeAction('useItem') && player) {
    powerUpMgr.useItem(player, racers, (msg) => hud.showToast(msg, 1.5));
  }

  const callbacks = {
    particles,
    onMiniTurbo: (r, charge) => {
      if (r.isPlayer) {
        audio.playTurbo();
        hud.showToast(charge > 0.72 ? '⚡ SUPER MINI-TURBO!' : '🔥 MINI-TURBO!', 1.1);
      }
    },
    onBoostPad: (r) => {
      if (r.isPlayer) {
        audio.playTurbo();
        hud.showToast('🚀 BOOST PAD!', 1.0);
      }
    },
    onLand: (r, impact) => {
      if (r.isPlayer && impact > 14) {
        cameraShake = Math.max(cameraShake, 0.25);
        audio.playBump();
      }
    },
    onLap: (r, newLap) => {
      if (r.isPlayer) {
        const isFinal = newLap === activeTrack.config.laps;
        audio.playLap(isFinal);
        hud.showToast(isFinal ? '🏁 PUTARAN TERAKHIR!' : `PUTARAN ${newLap}/${activeTrack.config.laps}`, 2.0);
      }
    },
    onFinish: (r) => {
      r.finishTime = raceTime;
      if (r.isPlayer && mode === 'racing') {
        mode = 'finished';
        if (speedLinesEl) speedLinesEl.classList.remove('active');
        audio.playFinish(r.rank <= 3);
        const sorted = [...racers].sort((a, b) => a.rank - b.rank);
        hud.showFinish(player, sorted);
      }
    },
  };

  const driveInput = input.getDriveInput();
  let aiCounter = 0;
  for (const r of racers) {
    if (r.isPlayer) {
      const autoInput = r.finished
        ? { throttle: 0.4, brake: 0, steer: 0, drift: false }
        : driveInput;
      r.update(dt, autoInput, canMove, callbacks);
    } else {
      const ctrl = aiControllers[aiCounter++];
      const aiInput = ctrl.getInput(
        dt,
        player ? player.totalProgress : 0,
        powerUpMgr.oilSlicks,
        activeTrack.obstacles
      );
      r.update(dt, aiInput, canMove, callbacks);
      if (canMove && !r.finished && ctrl.shouldUseItem(dt, racers)) {
        powerUpMgr.useItem(r, racers, null);
      }
    }
  }

  resolveCarCollisions();
  resolveObstacleCollisions(dt);

  const ranked = [...racers].sort((a, b) => b.totalProgress - a.totalProgress);
  ranked.forEach((r, idx) => {
    r.rank = idx + 1;
  });

  activeTrack.update(dt);
  powerUpMgr.update(dt, racers, (msg) => hud.showToast(msg, 1.6), (shake) => {
    cameraShake = Math.max(cameraShake, shake);
  });
  particles.update(dt);

  updateChaseCamera(dt);

  if (player) {
    const speedRatio = Math.abs(player.speed) / player.carSpec.stats.maxSpeed;
    audio.updateEngine(mode === 'racing', speedRatio, player.boostTimer > 0, player.isDrifting);
    hud.update(dt, player, racers, raceTime, activeTrack.config.laps);
  }

  renderer.render(scene, camera);
}

renderMenuCards();
updateMuteUI();
enterMenu();
requestAnimationFrame(animate);
