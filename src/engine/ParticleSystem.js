import * as THREE from 'three';

/**
 * Lightweight pooled 3D particle system for dust, drift sparks, exhaust, and explosions.
 */
export class ParticleSystem {
  constructor(scene, maxParticles = 280) {
    this.scene = scene;
    this.maxParticles = maxParticles;
    this.pool = [];
    this.cursor = 0;

    const geo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    for (let i = 0; i < maxParticles; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 1,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.pool.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        gravity: 0,
        startScale: 1,
        endScale: 0.1,
      });
    }
  }

  emit({
    x,
    y,
    z,
    vx = 0,
    vy = 2,
    vz = 0,
    color = 0xffffff,
    life = 0.45,
    gravity = -12,
    startScale = 1,
    endScale = 0.1,
  }) {
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxParticles;

    p.active = true;
    p.life = life;
    p.maxLife = life;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.gravity = gravity;
    p.startScale = startScale;
    p.endScale = endScale;

    p.mesh.position.set(x, y, z);
    p.mesh.material.color.setHex(color);
    p.mesh.material.opacity = 1;
    p.mesh.scale.setScalar(startScale);
    p.mesh.visible = true;
  }

  emitExplosion(x, y, z, count = 26) {
    const colors = [0xff6b00, 0xffd000, 0xff2e00, 0x333333];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 14;
      this.emit({
        x: x + (Math.random() - 0.5) * 0.8,
        y: y + 0.5,
        z: z + (Math.random() - 0.5) * 0.8,
        vx: Math.cos(angle) * spd,
        vy: 4 + Math.random() * 10,
        vz: Math.sin(angle) * spd,
        color: colors[i % colors.length],
        life: 0.45 + Math.random() * 0.35,
        gravity: -18,
        startScale: 1.4 + Math.random() * 1.1,
        endScale: 0.2,
      });
    }
  }

  update(dt) {
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.y += dt * 5;

      const t = 1 - p.life / p.maxLife;
      const s = p.startScale + (p.endScale - p.startScale) * t;
      p.mesh.scale.setScalar(Math.max(0.05, s));
      p.mesh.material.opacity = Math.max(0, 1 - t);
    }
  }

  clear() {
    for (const p of this.pool) {
      p.active = false;
      p.mesh.visible = false;
    }
  }

  dispose() {
    for (const p of this.pool) {
      this.scene.remove(p.mesh);
      p.mesh.material.dispose();
    }
    if (this.pool[0]) {
      this.pool[0].mesh.geometry.dispose();
    }
    this.pool = [];
  }
}
