/**
 * AI driver controller: spline lookahead steering, hazard & obstacle avoidance,
 * gentle rubber-banding, and tactical power-up usage.
 */
export class AIController {
  constructor(racer, skillOffset = 0) {
    this.racer = racer;
    this.preferredLane = ((Math.random() - 0.5) * 2) * 9.5;
    this.laneTimer = 2 + Math.random() * 4;
    this.skillFactor = 0.91 + skillOffset * 0.028;
    this.itemDecisionTimer = 0;
  }

  getInput(dt, playerProgress, hazards = [], obstacles = []) {
    const r = this.racer;
    const track = r.track;

    // Periodically vary racing line across wide road
    this.laneTimer -= dt;
    if (this.laneTimer <= 0) {
      this.laneTimer = 2.5 + Math.random() * 4;
      this.preferredLane = (Math.random() - 0.5) * 20;
    }

    let desiredLane = this.preferredLane;
    const frame = r.currentFrame;

    // Avoid nearby oil slicks & track obstacles ahead
    if (frame) {
      const avoidList = [...hazards, ...obstacles];
      for (const h of avoidList) {
        if (h.active === false) continue;
        const dx = h.pos.x - r.pos.x;
        const dz = h.pos.z - r.pos.z;
        if (dx * dx + dz * dz < 36 * 36) {
          const hLat = (h.pos.x - frame.center.x) * frame.right.x + (h.pos.z - frame.center.z) * frame.right.z;
          const avoidRadius = (h.radius || 2.5) + 3.8;
          if (Math.abs(hLat - desiredLane) < avoidRadius) {
            desiredLane = hLat > 0 ? Math.max(-11, hLat - 8.5) : Math.min(11, hLat + 8.5);
          }
        }
      }
    }

    const curS = frame ? frame.s : 0;
    const lookDist = 20 + Math.max(0, r.speed) * 0.28;
    const lookS = (curS + lookDist / track.totalLength) % 1;
    const targetFrame = track.getFrameAtS(lookS);

    const tx = targetFrame.pos.x + targetFrame.right.x * desiredLane;
    const tz = targetFrame.pos.z + targetFrame.right.z * desiredLane;

    const desiredHeading = Math.atan2(tx - r.pos.x, tz - r.pos.z);
    const angleDiff = Math.atan2(Math.sin(desiredHeading - r.heading), Math.cos(desiredHeading - r.heading));

    const steer = Math.max(-1, Math.min(1, angleDiff * 2.1));

    const diffToPlayer = playerProgress - r.totalProgress;
    let paceMult = this.skillFactor;
    if (diffToPlayer > 0.14) paceMult += 0.08;
    else if (diffToPlayer < -0.18) paceMult -= 0.06;

    const sharpTurn = Math.abs(angleDiff) > 0.48;
    const targetThrottle = sharpTurn ? 0.68 * paceMult : Math.min(1.0, paceMult);

    return {
      throttle: targetThrottle,
      brake: 0,
      steer,
      drift: Math.abs(angleDiff) > 0.56 && r.speed > 28,
    };
  }

  shouldUseItem(dt, allRacers) {
    const r = this.racer;
    if (!r.heldItem || r.rouletteTimer > 0) {
      this.itemDecisionTimer = 0;
      return false;
    }

    this.itemDecisionTimer += dt;
    if (this.itemDecisionTimer < 0.75) return false;

    if (r.heldItem === 'turbo') {
      return Math.abs(r.steerAngle) < 0.25;
    }
    if (r.heldItem === 'shield') {
      return true;
    }
    if (r.heldItem === 'rocket') {
      return allRacers.some((other) => other !== r && !other.finished && other.totalProgress > r.totalProgress && (other.totalProgress - r.totalProgress) < 0.28);
    }
    if (r.heldItem === 'oil') {
      return allRacers.some((other) => other !== r && other.totalProgress < r.totalProgress && (r.totalProgress - other.totalProgress) < 0.09);
    }
    return false;
  }
}
