/**
 * Keyboard + Touch input manager with edge-triggered action helpers.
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

    this._pendingActions = new Set();
    this._onFirstInteract = null;

    this._handleKeyDown = this._handleKeyDown.bind(this);
    this._handleKeyUp = this._handleKeyUp.bind(this);
    this._handleBlur = this._handleBlur.bind(this);

    window.addEventListener('keydown', this._handleKeyDown);
    window.addEventListener('keyup', this._handleKeyUp);
    window.addEventListener('blur', this._handleBlur);
  }

  setInteractCallback(cb) {
    this._onFirstInteract = cb;
  }

  bindTouchControls(container) {
    if (!container) return;
    const buttons = container.querySelectorAll('[data-key]');
    buttons.forEach((btn) => {
      const key = btn.dataset.key;
      const setState = (pressed, e) => {
        if (e) e.preventDefault();
        if (this._onFirstInteract) this._onFirstInteract();
        if (key === 'item' && pressed && !this.touch.item) {
          this._pendingActions.add('useItem');
        }
        this.touch[key] = pressed;
      };
      btn.addEventListener('touchstart', (e) => setState(true, e), { passive: false });
      btn.addEventListener('touchend', (e) => setState(false, e), { passive: false });
      btn.addEventListener('touchcancel', (e) => setState(false, e), { passive: false });
      btn.addEventListener('mousedown', (e) => setState(true, e));
      btn.addEventListener('mouseup', (e) => setState(false, e));
      btn.addEventListener('mouseleave', () => setState(false));
    });
  }

  _handleKeyDown(e) {
    if (this._onFirstInteract) this._onFirstInteract();
    const code = e.code;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      // Avoid scrolling page when playing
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
    Object.keys(this.touch).forEach((k) => {
      this.touch[k] = false;
    });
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
    const gas = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.gas;
    const brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.brake;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right;
    const drift = this.keys.has('Space') || this.touch.drift;

    return {
      throttle: gas ? 1 : 0,
      brake: brake ? 1 : 0,
      steer: (left ? 1 : 0) - (right ? 1 : 0),
      drift,
    };
  }
}
