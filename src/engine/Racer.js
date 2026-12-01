import * as THREE from 'three';

/**
 * Arcade kart physics, drift mini-turbo, ramp jumping, lap checkpoints, and status effects.
 */
export class Racer {
  constructor({ id, name, isPlayer, carSpec, meshController, track, spawnS, spawnLateral }) {
    this.id = id;
    this.name = name;
    this.isPlayer = isPlayer;
    this.carSpec = carSpec;
    this.meshController = meshController;
    this.mesh = meshController.root;
    this.track = track;

    this.pos = new THREE.Vector3();
    this.vy = 0;
    this.speed = 0;
    this.heading = 0;
    this.steerAngle = 0;

    // Drift & boost state
    this.isDrifting = false;
    this.driftDir = 0;
    this.driftCharge = 0; // 0..1
    this.driftYaw = 0;

    this.boostTimer = 0;
    this.boostStrength = 1.38;
    this.shieldTimer = 0;
    this.spinoutTimer = 0;
    this.spinoutAngle = 0;
    this.wrongWayTimer = 0;

    // Power-up state
    this.heldItem = null; // 'turbo' | 'rocket' | 'shield' | 'oil'
    this.rouletteTimer = 0;
    this.rouletteDisplayItem = null;

    // Track & lap progress
    this.frameHint = null;
    this.currentFrame = null;
    this.lap = 1;
    this.passedCheckpoints = [false, false, false];
    this.lastS = spawnS;
    this.totalProgress = -0.05;
    this.finished = false;
    this.finishTime = 0;
    this.rank = 1;

    this._wasOnRamp = false;
    this._airborne = false;
    this._heightAboveGround = 0;
    this._boostPadCooldown = 0;
    this._particleAccum = 0;

    this.placeAt(spawnS, spawnLateral);
  }

  placeAt(s, lateral = 0) {
    const frame = this.track.getFrameAtS(s);
    this.pos.copy(frame.pos).addScaledVector(frame.right, lateral);
    this.pos.y += 0.05;
    this.heading = Math.atan2(frame.tangent.x, frame.tangent.z);
    this.frameHint = frame.index;
    this.lastS = frame.s;
    this.vy = 0;
    this.speed = 0;
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.heading;
    this.currentFrame = this.track.getClosestFrame(this.pos, this.frameHint);
    this.totalProgress = (this.lap - 1) + (frame.s > 0.8 && !this.passedCheckpoints[0] ? frame.s - 1 : frame.s);
  }

  applyBoost(duration = 1.6, strength = 1.42) {
    this.boostTimer = Math.max(this.boostTimer, duration);
    this.boostStrength = Math.max(this.boostStrength, strength);
  }

  applySpinout(duration = 1.1) {
    if (this.shieldTimer > 0) {
      this.shieldTimer = 0;
      return 'blocked';
    }
    this.spinoutTimer = duration;
    this.isDrifting = false;
    this.driftCharge = 0;
    this.vy = Math.max(this.vy, 7.5);
    this.speed *= 0.45;
    return 'hit';
  }

  resetToTrack() {
    const f = this.currentFrame || this.track.getClosestFrame(this.pos, this.frameHint);
    this.pos.copy(f.center);
    this.pos.y += 1.0;
    this.heading = Math.atan2(f.tangent.x, f.tangent.z);
    this.speed = 0;
    this.vy = 0;
    this.isDrifting = false;
    this.driftCharge = 0;
    this.spinoutTimer = 0;
    this.spinoutAngle = 0;
  }

  update(dt, input, canMove, callbacks = {}) {
    const stats = this.carSpec.stats;
    if (this._boostPadCooldown > 0) this._boostPadCooldown -= dt;
    if (this.boostTimer > 0) this.boostTimer -= dt;
    if (this.shieldTimer > 0) this.shieldTimer -= dt;

    // Spinout handling
    if (this.spinoutTimer > 0) {
      this.spinoutTimer -= dt;
      this.spinoutAngle += dt * 12.5;
      this.speed *= Math.exp(-3.2 * dt);
      if (this.spinoutTimer <= 0) {
        this.spinoutAngle = 0;
      }
    }

    const activeInput = canMove && !this.finished && this.spinoutTimer <= 0
      ? input
      : { throttle: 0, brake: 0, steer: 0, drift: false };

    const frame = this.track.getClosestFrame(this.pos, this.frameHint);
    this.frameHint = frame.index;
    this.currentFrame = frame;

    // Off-road surface factor
    const onRoad = Math.abs(frame.lateralOffset) <= this.track.halfWidth + 0.4;
    const offroadFactor = onRoad || this.boostTimer > 0 ? 1.0 : stats.offroadGrip;

    const effectiveMaxSpeed = stats.maxSpeed * offroadFactor * (this.boostTimer > 0 ? this.boostStrength : 1.0);
    const reverseMax = -16;

    // Acceleration / Braking
    if (activeInput.throttle > 0) {
      const accelBoost = this.boostTimer > 0 ? 1.9 : 1.0;
      this.speed += stats.accel * accelBoost * activeInput.throttle * dt;
    } else if (activeInput.brake > 0) {
      if (this.speed > 2) {
        this.speed -= stats.accel * 1.85 * activeInput.brake * dt;
      } else {
        this.speed -= stats.accel * 0.75 * activeInput.brake * dt;
      }
    } else {
      // Natural rolling drag
      this.speed *= Math.exp(-1.55 * dt);
      if (Math.abs(this.speed) < 0.25) this.speed = 0;
    }

    // Clamp top speed smoothly
    if (this.speed > effectiveMaxSpeed) {
      this.speed = THREE.MathUtils.lerp(this.speed, effectiveMaxSpeed, 1 - Math.exp(-4.5 * dt));
    } else if (this.speed < reverseMax) {
      this.speed = reverseMax;
    }

    // Drift initiation & release
    const wantDrift = activeInput.drift && this.speed > 17 && !this._airborne;
    if (wantDrift && !this.isDrifting && Math.abs(activeInput.steer) > 0.1) {
      this.isDrifting = true;
      this.driftDir = activeInput.steer > 0 ? 1 : -1;
      this.driftCharge = 0;
      this.vy = Math.max(this.vy, 5.2); // Arcade hop!
    } else if (!activeInput.drift && this.isDrifting) {
      // Release drift -> award mini-turbo if charged!
      if (this.driftCharge >= 0.28) {
        const dur = (0.55 + this.driftCharge * 0.85) * (stats.driftBoost || 1);
        this.applyBoost(dur, 1.34);
        if (callbacks.onMiniTurbo) callbacks.onMiniTurbo(this, this.driftCharge);
      }
      this.isDrifting = false;
      this.driftDir = 0;
      this.driftCharge = 0;
    }

    // Steering & heading integration
    const speedNorm = Math.min(1, Math.abs(this.speed) / 26);
    const reverseSign = this.speed >= -0.5 ? 1 : -1;
    let turnRate = 0;

    if (this.isDrifting) {
      this.driftCharge = Math.min(1, this.driftCharge + dt * 0.72);
      const steerBias = this.driftDir * 0.88 + activeInput.steer * 0.45;
      turnRate = steerBias * stats.handling * 1.15 * speedNorm;
      const targetYaw = this.driftDir * 0.32 + activeInput.steer * 0.1;
      this.driftYaw = THREE.MathUtils.lerp(this.driftYaw, targetYaw, 1 - Math.exp(-10 * dt));
    } else {
      turnRate = activeInput.steer * stats.handling * speedNorm * reverseSign;
      this.driftYaw = THREE.MathUtils.lerp(this.driftYaw, 0, 1 - Math.exp(-10 * dt));
    }

    this.heading += turnRate * dt;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, activeInput.steer * 0.65, 1 - Math.exp(-12 * dt));

    // Integrate horizontal movement along heading (+Z forward)
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    this.pos.x += fx * this.speed * dt;
    this.pos.z += fz * this.speed * dt;

    // Re-sample closest track frame after horizontal move for accurate elevation & boundary
    const newFrame = this.track.getClosestFrame(this.pos, this.frameHint);
    this.frameHint = newFrame.index;
    this.currentFrame = newFrame;

    // Soft barrier containment so buggies stay on the course
    const maxLateral = this.track.halfWidth + 4.4;
    if (Math.abs(newFrame.lateralOffset) > maxLateral) {
      const sign = Math.sign(newFrame.lateralOffset);
      const excess = Math.abs(newFrame.lateralOffset) - maxLateral;
      this.pos.addScaledVector(newFrame.right, -sign * excess);
      this.speed *= 0.94;
      // Gently nudge heading back parallel to road
      const trackYaw = Math.atan2(newFrame.tangent.x, newFrame.tangent.z);
      const diff = Math.atan2(Math.sin(trackYaw - this.heading), Math.cos(trackYaw - this.heading));
      this.heading += diff * Math.min(1, dt * 6);
    }

    // Ramp launch & vertical gravity
    if (this._wasOnRamp && !newFrame.onRamp && !this._airborne && this.speed > 16) {
      this.vy = Math.max(this.vy, this.speed * Math.max(0.24, this._lastRampSlope * 1.15));
    } else if (newFrame.nearRampLip && !this._airborne && this.speed > 20 && this.vy < 4) {
      this.vy = Math.max(this.vy, this.speed * Math.max(0.25, newFrame.rampSlope * 1.18));
    }
    this._wasOnRamp = newFrame.onRamp;
    this._lastRampSlope = newFrame.rampSlope;

    this.vy -= 32 * dt;
    this.pos.y += this.vy * dt;

    if (this.pos.y <= newFrame.groundY) {
      const impact = -this.vy;
      this.pos.y = newFrame.groundY;
      this.vy = 0;
      if (this._airborne && impact > 9 && callbacks.onLand) {
        callbacks.onLand(this, impact);
      }
      this._airborne = false;
    } else {
      this._airborne = (this.pos.y - newFrame.groundY) > 0.35;
    }
    this._heightAboveGround = Math.max(0, this.pos.y - newFrame.groundY);

    // Boost pad trigger
    if (newFrame.onBoostPad && !this._airborne && this._boostPadCooldown <= 0) {
      this._boostPadCooldown = 0.7;
      this.applyBoost(1.4, 1.45);
      if (callbacks.onBoostPad) callbacks.onBoostPad(this);
    }

    // Wrong way check
    const dotForward = fx * newFrame.tangent.x + fz * newFrame.tangent.z;
    if (canMove && !this.finished && this.speed > 10 && dotForward < -0.35) {
      this.wrongWayTimer += dt;
    } else {
      this.wrongWayTimer = 0;
    }

    // Checkpoint & Lap tracking
    this._updateLapProgress(newFrame.s, callbacks);

    // Update 3D mesh transforms & visuals
    this.mesh.position.copy(this.pos);
    const slopePitch = -Math.asin(THREE.MathUtils.clamp(newFrame.tangent.y, -0.5, 0.5)) * 0.7;
    const airPitch = this._airborne ? THREE.MathUtils.clamp(-this.vy * 0.02, -0.25, 0.25) : 0;

    this.meshController.updateVisuals(dt, {
      heading: this.heading,
      speed: this.speed,
      steerAngle: this.steerAngle,
      driftYaw: this.driftYaw,
      isBoosting: this.boostTimer > 0,
      isBraking: activeInput.brake > 0,
      hasShield: this.shieldTimer > 0,
      spinoutAngle: this.spinoutAngle,
      pitch: slopePitch + airPitch - (this.boostTimer > 0 ? 0.04 : 0),
      roll: -activeInput.steer * speedNorm * 0.08,
      airborne: this._airborne,
      heightAboveGround: this._heightAboveGround,
    });

    // Emit dust / drift sparks
    if (callbacks.particles && !this._airborne && Math.abs(this.speed) > 10) {
      this._emitWheelParticles(dt, callbacks.particles, onRoad);
    }
  }

  _updateLapProgress(curS, callbacks) {
    // Sector checkpoints at 25%, 50%, 75%
    if (curS >= 0.22 && curS <= 0.36) this.passedCheckpoints[0] = true;
    if (curS >= 0.45 && curS <= 0.60 && this.passedCheckpoints[0]) this.passedCheckpoints[1] = true;
    if (curS >= 0.70 && curS <= 0.85 && this.passedCheckpoints[1]) this.passedCheckpoints[2] = true;

    // Crossing the start/finish line forward (from ~0.85..1.0 to ~0.0..0.15)
    if (this.lastS > 0.82 && curS < 0.18) {
      if (this.passedCheckpoints[0] && this.passedCheckpoints[1] && this.passedCheckpoints[2]) {
        this.passedCheckpoints = [false, false, false];
        if (!this.finished) {
          if (this.lap >= this.track.config.laps) {
            this.finished = true;
            if (callbacks.onFinish) callbacks.onFinish(this);
          } else {
            this.lap += 1;
            if (callbacks.onLap) callbacks.onLap(this, this.lap);
          }
        }
      }
    }

    this.lastS = curS;

    // Compute continuous race progress (starts slightly < 0 behind start line on Lap 1)
    let lapFrac = curS;
    if (this.lap === 1 && !this.passedCheckpoints[0] && curS > 0.75) {
      lapFrac = curS - 1;
    }
    this.totalProgress = this.finished
      ? this.track.config.laps + 10 - this.finishTime * 0.001
      : (this.lap - 1) + lapFrac;
  }

  _emitWheelParticles(dt, particles, onRoad) {
    this._particleAccum += dt;
    const rate = this.isDrifting || this.boostTimer > 0 ? 0.025 : 0.065;
    if (this._particleAccum < rate) return;
    this._particleAccum = 0;

    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const rx = fz;
    const rz = -fx;

    let color = onRoad ? 0xe7d3a8 : 0xc29b61;
    if (this.track.config.id === 'volcano') color = onRoad ? 0x57534e : 0xef4444;
    if (this.track.config.id === 'jungle') color = onRoad ? 0x86efac : 0x4d7c0f;

    if (this.isDrifting) {
      color = this.driftCharge > 0.75 ? 0xec4899 : this.driftCharge > 0.35 ? 0xf59e0b : 0x38bdf8;
    } else if (this.boostTimer > 0) {
      color = 0xff7b00;
    }

    const side = Math.random() > 0.5 ? 1 : -1;
    particles.emit({
      x: this.pos.x - fx * 1.45 + rx * side * 0.9,
      y: this.pos.y + 0.25,
      z: this.pos.z - fz * 1.45 + rz * side * 0.9,
      vx: -fx * 3 + (Math.random() - 0.5) * 2.5,
      vy: 1.8 + Math.random() * 2.2,
      vz: -fz * 3 + (Math.random() - 0.5) * 2.5,
      color,
      life: this.isDrifting ? 0.28 : 0.38,
      gravity: -8,
      startScale: this.isDrifting ? 0.85 : 0.7,
      endScale: 0.1,
    });
  }
}
