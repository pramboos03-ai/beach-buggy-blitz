/**
 * Keyboard + Multi-Touch Pointer InputManager with thumb-slide steering and auto-gas.
 */
export class InputManager {
  constructor() {
    this.keys = new Set();
    this.touch = {
      left: false,
      right: false,
      gas: false,
      brake: false,
      drift: false,
      item: false,
    };
    this.autoGas = false;

    this._activePointers = new Map(); // pointerId -> { key }
    this._touchBtns = new Map(); // key -> HTMLElement
    this._pendingActions = new Set();
    this._onFirstInteract = null;

    this._handleKeyDown = this._handleKeyDown.bind(this);
    this._handleKeyUp = this._handleKeyUp.bind(this);
    this._handleBlur = this._handleBlur.bind(this);
    this._handleVisibility = this._handleVisibility.bind(this);

    window.addEventListener('keydown', this._handleKeyDown);
    window.addEventListener('keyup', this._handleKeyUp);
    window.addEventListener('blur', this._handleBlur);
    document.addEventListener('visibilitychange', this._handleVisibility);
  }

  setInteractCallback(cb) {
    this._onFirstInteract = cb;
  }

  setAutoGas(enabled) {
    this.autoGas = Boolean(enabled);
    return this.autoGas;
  }

  toggleAutoGas() {
    this.autoGas = !this.autoGas;
    return this.autoGas;
  }

  triggerAction(name) {
    if (this._onFirstInteract) this._onFirstInteract();
    this._pendingActions.add(name);
  }

  _syncTouchFromPointers() {
    const prevItem = this.touch.item;
    Object.keys(this.touch).forEach((k) => {
      this.touch[k] = false;
    });
    for (const entry of this._activePointers.values()) {
      if (entry.key in this.touch) {
        this.touch[entry.key] = true;
      }
    }
    if (this.touch.item && !prevItem) {
      this._pendingActions.add('useItem');
    }
    for (const [k, btn] of this._touchBtns.entries()) {
      btn.classList.toggle('pressed', Boolean(this.touch[k]));
    }
  }

  bindTouchControls(container) {
    if (!container) return;

    const buttons = container.querySelectorAll('[data-key]');
    buttons.forEach((btn) => {
      const key = btn.dataset.key;
      this._touchBtns.set(key, btn);

      // Left/right are handled smoothly by the steer pad container for thumb-slide steering
      if (key === 'left' || key === 'right') return;

      const release = (e) => {
        if (this._activePointers.delete(e.pointerId)) {
          this._syncTouchFromPointers();
        }
      };

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (this._onFirstInteract) this._onFirstInteract();
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if unsupported
        }
        this._activePointers.set(e.pointerId, { key });
        this._syncTouchFromPointers();
      });

      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
    });

    const steerPad = container.querySelector('#touch-steer-pad');
    if (steerPad) {
      const getSteerKey = (clientX) => {
        const rect = steerPad.getBoundingClientRect();
        return clientX < rect.left + rect.width * 0.5 ? 'left' : 'right';
      };

      const releaseSteer = (e) => {
        if (this._activePointers.delete(e.pointerId)) {
          this._syncTouchFromPointers();
        }
      };

      steerPad.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (this._onFirstInteract) this._onFirstInteract();
        try {
          steerPad.setPointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
        this._activePointers.set(e.pointerId, { key: getSteerKey(e.clientX) });
        this._syncTouchFromPointers();
      });

      steerPad.addEventListener('pointermove', (e) => {
        if (!this._activePointers.has(e.pointerId)) return;
        const nextKey = getSteerKey(e.clientX);
        const cur = this._activePointers.get(e.pointerId);
        if (cur.key !== nextKey) {
          cur.key = nextKey;
          this._syncTouchFromPointers();
        }
      });

      steerPad.addEventListener('pointerup', releaseSteer);
      steerPad.addEventListener('pointercancel', releaseSteer);
      steerPad.addEventListener('lostpointercapture', releaseSteer);
    }
  }

  _handleKeyDown(e) {
    if (this._onFirstInteract) this._onFirstInteract();
    const code = e.code;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      if (document.activeElement?.tagName !== 'BUTTON') {
        e.preventDefault();
      }
    }

    if (!this.keys.has(code)) {
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') {
        this._pendingActions.add('useItem');
      } else if (code === 'KeyR') {
        this._pendingActions.add('reset');
      } else if (code === 'KeyC') {
        this._pendingActions.add('camera');
      } else if (code === 'KeyP' || code === 'Escape') {
        this._pendingActions.add('pause');
      } else if (code === 'KeyM') {
        this._pendingActions.add('mute');
      }
    }
    this.keys.add(code);
  }

  _handleKeyUp(e) {
    this.keys.delete(e.code);
  }

  _handleBlur() {
    this.keys.clear();
    this._activePointers.clear();
    this._syncTouchFromPointers();
  }

  _handleVisibility() {
    if (document.hidden) {
      this._handleBlur();
    }
  }

  consumeAction(name) {
    if (this._pendingActions.has(name)) {
      this._pendingActions.delete(name);
      return true;
    }
    return false;
  }

  clearPendingActions() {
    this._pendingActions.clear();
  }

  getDriveInput() {
    const manualGas = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.gas;
    const brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.brake;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right;
    const drift = this.keys.has('Space') || this.touch.drift;

    const gas = manualGas || (this.autoGas && !brake);

    return {
      throttle: gas ? 1 : 0,
      brake: brake ? 1 : 0,
      steer: (left ? 1 : 0) - (right ? 1 : 0),
      drift,
    };
  }
}
