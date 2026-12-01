import * as THREE from 'three';

export const POWERUPS = {
  turbo: { id: 'turbo', name: 'NITRO TURBO', icon: '🔥', color: '#ff7a18' },
  rocket: { id: 'rocket', name: 'ROKET KEJAR', icon: '🚀', color: '#ef4444' },
  shield: { id: 'shield', name: 'PERISAI ENERGI', icon: '🛡️', color: '#22d3ee' },
  oil: { id: 'oil', name: 'JEBAKAN OLI', icon: '🛢️', color: '#a855f7' },
};

const POWERUP_KEYS = ['turbo', 'rocket', 'shield', 'oil'];

function createMysteryBoxTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#fde047');
  grad.addColorStop(0.5, '#f59e0b');
  grad.addColorStop(1, '#ea580c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Border frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 18;
  ctx.strokeRect(14, 14, 228, 228);

  // Bold '?' symbol
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 165px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 12;
  ctx.fillText('?', 128, 138);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Manages Mystery Item Boxes, roulette spins, 3D homing rockets, and glossy oil slick hazards.
 */
export class PowerUpManager {
  constructor(scene, track, particles, audio) {
    this.scene = scene;
    this.track = track;
    this.particles = particles;
    this.audio = audio;

    this.boxes = [];
    this.rockets = [];
    this.oilSlicks = [];
    this._rouletteSoundAccum = 0;

    this._boxTex = createMysteryBoxTexture();
    this._spawnItemBoxes();
  }

  _spawnItemBoxes() {
    const rows = this.track.config.itemRows || [0.15, 0.35, 0.55, 0.75, 0.9];
    const laterals = [-9.0, -3.0, 3.0, 9.0];

    const boxGeo = new THREE.BoxGeometry(1.85, 1.85, 1.85);
    const innerGeo = new THREE.OctahedronGeometry(0.62, 0);
    const ringGeo = new THREE.TorusGeometry(1.25, 0.08, 8, 24);

    for (const s of rows) {
      const frame = this.track.getFrameAtS(s);
      for (const lat of laterals) {
        const pos = frame.pos.clone().addScaledVector(frame.right, lat);
        pos.y += 1.55;

        const mat = new THREE.MeshPhysicalMaterial({
          map: this._boxTex,
          emissive: '#f59e0b',
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.88,
          roughness: 0.14,
          clearcoat: 1.0,
        });
        const mesh = new THREE.Mesh(boxGeo, mat);
        mesh.position.copy(pos);
        mesh.castShadow = true;

        const core = new THREE.Mesh(
          innerGeo,
          new THREE.MeshBasicMaterial({ color: '#ffffff', wireframe: true })
        );
        mesh.add(core);

        const halo = new THREE.Mesh(
          ringGeo,
          new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.55 })
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.y = -1.1;
        mesh.add(halo);

        this.scene.add(mesh);
        this.boxes.push({
          mesh,
          baseY: pos.y,
          pos,
          active: true,
          respawnTimer: 0,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }
  }

  _rollPowerUpForRank(rank) {
    const r = Math.random();
    if (rank === 1) {
      if (r < 0.42) return 'shield';
      if (r < 0.82) return 'oil';
      return 'turbo';
    }
    if (rank <= 3) {
      if (r < 0.32) return 'turbo';
      if (r < 0.62) return 'rocket';
      if (r < 0.84) return 'shield';
      return 'oil';
    }
    if (r < 0.48) return 'turbo';
    if (r < 0.86) return 'rocket';
    return 'shield';
  }

  useItem(racer, racers, onNotify) {
    if (!racer.heldItem || racer.rouletteTimer > 0) return false;
    const item = racer.heldItem;
    racer.heldItem = null;

    if (item === 'turbo') {
      racer.applyBoost(2.3, 1.46);
      if (racer.isPlayer) this.audio.playTurbo();
      if (racer.isPlayer && onNotify) onNotify('🔥 NITRO TURBO!');
      return true;
    }

    if (item === 'shield') {
      racer.shieldTimer = 5.5;
      racer.applyBoost(0.7, 1.15);
      if (racer.isPlayer) this.audio.playShield();
      if (racer.isPlayer && onNotify) onNotify('🛡️ PERISAI AKTIF!');
      return true;
    }

    if (item === 'oil') {
      this._dropOil(racer);
      if (racer.isPlayer) this.audio.playOilSlip();
      if (racer.isPlayer && onNotify) onNotify('🛢️ OLI DIJATUHKAN!');
      return true;
    }

    if (item === 'rocket') {
      this._launchRocket(racer, racers);
      if (racer.isPlayer) this.audio.playRocketLaunch();
      if (racer.isPlayer && onNotify) onNotify('🚀 ROKET DILUNCURKAN!');
      return true;
    }

    return false;
  }

  _dropOil(owner) {
    const fx = Math.sin(owner.heading);
    const fz = Math.cos(owner.heading);
    const pos = owner.pos.clone();
    pos.x -= fx * 2.8;
    pos.z -= fz * 2.8;

    const frame = this.track.getClosestFrame(pos, owner.frameHint);
    pos.y = frame.groundY + 0.06;

    const group = new THREE.Group();
    group.position.copy(pos);

    const slickMat = new THREE.MeshPhysicalMaterial({
      color: '#0f172a',
      roughness: 0.06,
      metalness: 0.65,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const puddle = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.35, 0.08, 20), slickMat);
    group.add(puddle);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.5;
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), slickMat);
      drop.scale.set(1.4, 0.28, 1.1);
      drop.position.set(Math.cos(a) * 1.9, 0.04, Math.sin(a) * 1.9);
      group.add(drop);
    }

    this.scene.add(group);
    this.oilSlicks.push({
      mesh: group,
      pos,
      owner,
      graceTimer: 0.75,
      life: 16,
    });
  }

  _launchRocket(owner, racers) {
    const group = new THREE.Group();
    const redMat = new THREE.MeshPhysicalMaterial({
      color: '#ef4444',
      emissive: '#991b1b',
      emissiveIntensity: 0.45,
      clearcoat: 0.85,
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 1.85, 12), redMat);
    body.rotation.x = Math.PI / 2;
    group.add(body);

    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.34, 0.7, 12),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.5, roughness: 0.25 })
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 1.25;
    group.add(tip);

    // 4 Tail fins
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.65, 0.48), redMat);
      const ang = (i / 4) * Math.PI * 2;
      fin.position.set(Math.cos(ang) * 0.34, Math.sin(ang) * 0.34, -0.75);
      fin.rotation.z = ang + Math.PI / 2;
      group.add(fin);
    }

    const nozzleGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 8),
      new THREE.MeshBasicMaterial({ color: '#fbbf24' })
    );
    nozzleGlow.position.z = -1.0;
    group.add(nozzleGlow);

    const frame = owner.currentFrame || this.track.getClosestFrame(owner.pos, owner.frameHint);
    const startS = (frame.s + 3.5 / this.track.totalLength) % 1;
    const pos = owner.pos.clone();
    pos.y += 1.05;
    group.position.copy(pos);
    this.scene.add(group);

    let target = null;
    let bestDelta = Infinity;
    for (const other of racers) {
      if (other === owner || other.finished) continue;
      const delta = other.totalProgress - owner.totalProgress;
      if (delta > 0 && delta < bestDelta) {
        bestDelta = delta;
        target = other;
      }
    }

    this.rockets.push({
      mesh: group,
      owner,
      target,
      s: startS,
      lateral: frame.lateralOffset,
      speed: 88,
      life: 4.5,
      pos,
    });
  }

  update(dt, racers, onNotify, onCameraShake) {
    const time = performance.now() * 0.001;
    for (const box of this.boxes) {
      if (!box.active) {
        box.respawnTimer -= dt;
        if (box.respawnTimer <= 0) {
          box.active = true;
          box.mesh.visible = true;
        }
        continue;
      }
      box.mesh.rotation.y += dt * 2.1;
      box.mesh.rotation.x = Math.sin(time * 2 + box.phase) * 0.22;
      box.mesh.position.y = box.baseY + Math.sin(time * 3 + box.phase) * 0.28;

      for (const r of racers) {
        if (r.finished) continue;
        const dx = r.pos.x - box.pos.x;
        const dy = (r.pos.y + 0.8) - box.pos.y;
        const dz = r.pos.z - box.pos.z;
        if (dx * dx + dy * dy + dz * dz < 6.8) {
          box.active = false;
          box.respawnTimer = 5.0;
          box.mesh.visible = false;

          if (!r.heldItem && r.rouletteTimer <= 0) {
            r.rouletteTimer = 0.85;
            r.heldItem = this._rollPowerUpForRank(r.rank);
            r.rouletteDisplayItem = POWERUP_KEYS[0];
          }
          break;
        }
      }
    }

    for (const r of racers) {
      if (r.rouletteTimer > 0) {
        r.rouletteTimer -= dt;
        const idx = Math.floor((r.rouletteTimer * 14) % POWERUP_KEYS.length);
        r.rouletteDisplayItem = POWERUP_KEYS[Math.abs(idx)];
        if (r.isPlayer) {
          this._rouletteSoundAccum += dt;
          if (this._rouletteSoundAccum >= 0.11) {
            this._rouletteSoundAccum = 0;
            this.audio.playRouletteTick();
          }
        }
        if (r.rouletteTimer <= 0) {
          r.rouletteTimer = 0;
          r.rouletteDisplayItem = r.heldItem;
          if (r.isPlayer) this.audio.playItemLock();
        }
      }
    }

    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const rk = this.rockets[i];
      rk.life -= dt;
      if (rk.life <= 0) {
        this._removeRocket(i);
        continue;
      }

      rk.s = (rk.s + (rk.speed * dt) / this.track.totalLength) % 1;
      const frame = this.track.getFrameAtS(rk.s);

      if (rk.target && !rk.target.finished && rk.target.currentFrame) {
        const targetLat = rk.target.currentFrame.lateralOffset;
        rk.lateral = THREE.MathUtils.lerp(rk.lateral, targetLat, 1 - Math.exp(-5 * dt));
      }

      rk.pos.copy(frame.pos).addScaledVector(frame.right, rk.lateral);
      rk.pos.y += 1.05;
      rk.mesh.position.copy(rk.pos);
      rk.mesh.rotation.y = Math.atan2(frame.tangent.x, frame.tangent.z);

      this.particles.emit({
        x: rk.pos.x,
        y: rk.pos.y,
        z: rk.pos.z,
        vx: (Math.random() - 0.5) * 2,
        vy: (Math.random() - 0.5) * 2,
        vz: (Math.random() - 0.5) * 2,
        color: Math.random() > 0.4 ? 0xf97316 : 0xe2e8f0,
        life: 0.25,
        gravity: 0,
        startScale: 1.0,
        endScale: 0.15,
      });

      let hit = false;
      for (const r of racers) {
        if (r === rk.owner || r.finished) continue;
        const dx = r.pos.x - rk.pos.x;
        const dz = r.pos.z - rk.pos.z;
        const dy = (r.pos.y + 0.8) - rk.pos.y;
        if (dx * dx + dz * dz + dy * dy < 9.5) {
          const outcome = r.applySpinout(1.25);
          this.particles.emitExplosion(rk.pos.x, rk.pos.y, rk.pos.z, 26);
          this.audio.playExplosion();
          if (onCameraShake && (r.isPlayer || rk.owner.isPlayer)) {
            onCameraShake(0.65);
          }
          if (r.isPlayer && onNotify) {
            onNotify(outcome === 'blocked' ? '🛡️ PERISAI MENANGKIS ROKET!' : '💥 TERKENA ROKET!');
          } else if (rk.owner.isPlayer && onNotify) {
            onNotify(`🚀 ROKET MENGENAI ${r.name.toUpperCase()}!`);
          }
          hit = true;
          break;
        }
      }
      if (hit) {
        this._removeRocket(i);
      }
    }

    for (let i = this.oilSlicks.length - 1; i >= 0; i--) {
      const oil = this.oilSlicks[i];
      oil.life -= dt;
      if (oil.graceTimer > 0) oil.graceTimer -= dt;
      if (oil.life <= 0) {
        this._removeOil(i);
        continue;
      }

      for (const r of racers) {
        if (r.finished || r.spinoutTimer > 0) continue;
        if (r === oil.owner && oil.graceTimer > 0) continue;
        const dx = r.pos.x - oil.pos.x;
        const dz = r.pos.z - oil.pos.z;
        const dy = Math.abs(r.pos.y - oil.pos.y);
        if (dx * dx + dz * dz < 6.2 && dy < 1.6) {
          const outcome = r.applySpinout(1.0);
          if (r.isPlayer) {
            this.audio.playOilSlip();
            if (onNotify) {
              onNotify(outcome === 'blocked' ? '🛡️ PERISAI MENANGKIS OLI!' : '🛢️ TERPELESET OLI!');
            }
          }
          this._removeOil(i);
          break;
        }
      }
    }
  }

  _removeOil(idx) {
    const oil = this.oilSlicks[idx];
    this.scene.remove(oil.mesh);
    oil.mesh.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    this.oilSlicks.splice(idx, 1);
  }

  _removeRocket(idx) {
    const rk = this.rockets[idx];
    this.scene.remove(rk.mesh);
    rk.mesh.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    this.rockets.splice(idx, 1);
  }

  dispose() {
    for (const box of this.boxes) {
      this.scene.remove(box.mesh);
      box.mesh.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
    }
    this.boxes = [];
    while (this.rockets.length) this._removeRocket(0);
    while (this.oilSlicks.length) this._removeOil(0);
    if (this._boxTex) this._boxTex.dispose();
  }
}
