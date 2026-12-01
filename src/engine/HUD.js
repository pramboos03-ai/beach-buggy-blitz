import { POWERUPS } from './PowerUpManager.js';

export function formatTime(sec) {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}

/**
 * Controls the in-race HUD DOM elements, notifications, countdown, podium, and 2D minimap.
 */
export class HUD {
  constructor() {
    this.root = document.getElementById('race-hud');
    this.posNum = document.getElementById('hud-pos-num');
    this.posSuf = document.getElementById('hud-pos-suf');
    this.lapEl = document.getElementById('hud-lap');
    this.timerEl = document.getElementById('hud-timer');
    this.speedEl = document.getElementById('hud-speed');

    this.driftFill = document.getElementById('drift-bar-fill');
    this.driftText = document.getElementById('drift-level-text');

    this.powerupSlot = document.getElementById('powerup-slot');
    this.powerupIcon = document.getElementById('powerup-icon');
    this.powerupName = document.getElementById('powerup-name');

    this.shieldPill = document.getElementById('shield-pill');
    this.turboPill = document.getElementById('turbo-pill');

    this.countdownBanner = document.getElementById('countdown-banner');
    this.eventToast = document.getElementById('event-toast');
    this.wrongWayBanner = document.getElementById('wrong-way-banner');

    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');

    this.pauseOverlay = document.getElementById('pause-overlay');
    this.finishOverlay = document.getElementById('finish-overlay');
    this.finishBadge = document.getElementById('finish-badge');
    this.finishTitle = document.getElementById('finish-title');
    this.finishSub = document.getElementById('finish-sub');
    this.standingsList = document.getElementById('standings-list');

    this._toastTimer = 0;
    this._minimapProjection = null;
  }

  setVisible(visible) {
    this.root.classList.toggle('hidden', !visible);
  }

  setTrackMinimap(track) {
    // Precompute bounding box for crisp 2D projection
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const f of track.frames) {
      if (f.pos.x < minX) minX = f.pos.x;
      if (f.pos.x > maxX) maxX = f.pos.x;
      if (f.pos.z < minZ) minZ = f.pos.z;
      if (f.pos.z > maxZ) maxZ = f.pos.z;
    }
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const pad = 16;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const offX = (w - spanX * scale) * 0.5 - minX * scale;
    const offY = (h - spanZ * scale) * 0.5 - minZ * scale;

    this._minimapProjection = { scale, offX, offY, track };
  }

  showToast(text, duration = 1.6) {
    this.eventToast.textContent = text;
    this.eventToast.classList.remove('hidden');
    this._toastTimer = duration;
  }

  setCountdown(text, isGo = false) {
    if (!text) {
      this.countdownBanner.classList.add('hidden');
      this.countdownBanner.classList.remove('go');
      return;
    }
    this.countdownBanner.textContent = text;
    this.countdownBanner.classList.remove('hidden');
    this.countdownBanner.classList.toggle('go', isGo);
  }

  setPaused(paused) {
    this.pauseOverlay.classList.toggle('hidden', !paused);
  }

  hideFinish() {
    this.finishOverlay.classList.add('hidden');
  }

  showFinish(player, sortedRacers) {
    const rank = player.rank;
    const medal = rank === 1 ? '🏆 JUARA 1!' : rank === 2 ? '🥈 PERINGKAT 2!' : rank === 3 ? '🥉 PERINGKAT 3!' : `🏁 FINIS KE-${rank}`;
    this.finishBadge.textContent = medal;
    this.finishTitle.textContent = rank <= 3 ? 'PODIUM TERCAPAI!' : 'BALAPAN SELESAI!';
    this.finishSub.textContent = `Waktu Kamu: ${formatTime(player.finishTime)}`;

    this.standingsList.innerHTML = '';
    sortedRacers.forEach((r, idx) => {
      const row = document.createElement('div');
      row.className = `standing-row${r.isPlayer ? ' is-player' : ''}`;
      const timeText = r.finished ? formatTime(r.finishTime) : 'Selesai (AI)';
      row.innerHTML = `
        <div class="standing-left">
          <span class="standing-rank">#${idx + 1}</span>
          <span class="standing-dot" style="background:${r.carSpec.bodyColor}"></span>
          <span>${r.name}${r.isPlayer ? ' (Kamu)' : ''}</span>
        </div>
        <span>${timeText}</span>
      `;
      this.standingsList.appendChild(row);
    });

    this.finishOverlay.classList.remove('hidden');
  }

  update(dt, player, racers, raceTime, totalLaps) {
    if (this._toastTimer > 0) {
      this._toastTimer -= dt;
      if (this._toastTimer <= 0) {
        this.eventToast.classList.add('hidden');
      }
    }

    // Position
    const suffixes = ['st', 'nd', 'rd', 'th', 'th', 'th'];
    this.posNum.textContent = String(player.rank);
    this.posSuf.textContent = suffixes[player.rank - 1] || 'th';

    // Lap & Timer
    this.lapEl.textContent = `LAP ${Math.min(player.lap, totalLaps)}/${totalLaps}`;
    this.timerEl.textContent = formatTime(raceTime);

    // Speedometer (scaled to exciting arcade km/h)
    const kmh = Math.round(Math.abs(player.speed) * 2.45);
    this.speedEl.textContent = String(kmh);

    // Drift charge bar
    const pct = Math.round(player.driftCharge * 100);
    this.driftFill.style.width = `${pct}%`;
    if (player.isDrifting) {
      this.driftText.textContent = pct >= 75 ? 'MAX!' : pct >= 28 ? 'MINI-TURBO' : 'CHARGING';
    } else {
      this.driftText.textContent = player.boostTimer > 0 ? 'BOOSTING!' : 'SIAP';
    }

    // Status pills
    this.shieldPill.classList.toggle('hidden', player.shieldTimer <= 0);
    this.turboPill.classList.toggle('hidden', player.boostTimer <= 0);
    this.wrongWayBanner.classList.toggle('hidden', player.wrongWayTimer < 0.85);

    // Power-up slot
    if (player.rouletteTimer > 0) {
      const info = POWERUPS[player.rouletteDisplayItem] || POWERUPS.turbo;
      this.powerupSlot.className = 'powerup-slot roulette';
      this.powerupIcon.textContent = info.icon;
      this.powerupName.textContent = 'MENGACAK...';
    } else if (player.heldItem) {
      const info = POWERUPS[player.heldItem];
      this.powerupSlot.className = 'powerup-slot ready';
      this.powerupIcon.textContent = info.icon;
      this.powerupName.textContent = info.name;
    } else {
      this.powerupSlot.className = 'powerup-slot empty';
      this.powerupIcon.textContent = '?';
      this.powerupName.textContent = 'KOSONG';
    }

    this._drawMinimap(racers);
  }

  _drawMinimap(racers) {
    const proj = this._minimapProjection;
    if (!proj) return;
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const { scale, offX, offY, track } = proj;
    const frames = track.frames;

    // Road outline
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < frames.length; i += 3) {
      const x = frames[i].pos.x * scale + offX;
      const y = frames[i].pos.z * scale + offY;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Start line marker
    const sf = frames[0].pos;
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(sf.x * scale + offX, sf.z * scale + offY, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // AI dots first, then player on top
    for (const r of racers) {
      if (r.isPlayer) continue;
      const x = r.pos.x * scale + offX;
      const y = r.pos.z * scale + offY;
      ctx.fillStyle = r.carSpec.bodyColor;
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    const player = racers.find((r) => r.isPlayer);
    if (player) {
      const px = player.pos.x * scale + offX;
      const py = player.pos.z * scale + offY;
      ctx.fillStyle = '#ffcf33';
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}
