(() => {
  const heroSelector = 'slideshow-component[data-pp-hero]';

  class HomepageHero {
    constructor(element) {
      this.element = element;
      this.slider = element.querySelector('.slideshow');
      this.slides = Array.from(this.slider.querySelectorAll('.slideshow__slide'));
      this.pagination = Array.from(element.querySelectorAll('.slider-counter__link'));
      this.counter = element.querySelector('.slider-counter--current');
      this.previous = element.querySelector('button[name="previous"]');
      this.next = element.querySelector('button[name="next"]');
      this.playButton = element.querySelector('.slideshow__autoplay');
      this.loop = element.dataset.loop !== 'false';
      this.pauseOnHover = element.dataset.hoverPause !== 'false';
      this.duration = Number(element.dataset.transition) || 600;
      this.interval = (Number(this.slider.dataset.speed) || 5) * 1000;
      this.playing = this.slider.dataset.autoplay === 'true';
      this.motion = matchMedia('(prefers-reduced-motion: reduce)');
      this.rtl = getComputedStyle(this.slider).direction === 'rtl' ? -1 : 1;
      this.index = 0;
      this.inView = false;
      this.events = new AbortController();

      if (!this.slides.length) return;
      this.render();
      element.toggleAttribute('data-pp-hero-ready', true);
      if (this.slides.length < 2) return;

      this.listen(this.previous, 'click', () => this.step(-1));
      this.listen(this.next, 'click', () => this.step(1));
      this.pagination.forEach((button, index) => {
        this.listen(button, 'click', () => this.go(index, Math.sign(index - this.index)));
      });
      this.listen(this.playButton, 'click', () => {
        this.playing = !this.playing;
        if (this.playing && !this.loop && this.index === this.slides.length - 1) this.showImmediately(0);
        this.schedule();
      });

      this.listen(element, 'keydown', (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        this.step((event.key === 'ArrowRight' ? 1 : -1) * this.rtl);
      });
      this.listen(element, 'pointerenter', (event) => {
        if (event.pointerType !== 'mouse' || !this.pauseOnHover) return;
        this.hovering = true;
        this.schedule();
      });
      this.listen(element, 'pointerleave', (event) => {
        if (event.pointerType !== 'mouse' || !this.hovering) return;
        this.hovering = false;
        this.schedule();
      });
      this.listen(element, 'focusin', () => this.schedule());
      this.listen(element, 'focusout', () => queueMicrotask(() => this.schedule()));

      this.listen(this.slider, 'pointerdown', (event) => this.startSwipe(event));
      this.listen(this.slider, 'pointerup', (event) => this.endSwipe(event));
      this.listen(this.slider, 'pointercancel', (event) => this.endSwipe(event));
      this.listen(this.slider, 'click', (event) => {
        if (!event.detail || performance.now() >= (this.suppressClickUntil || 0)) return;
        event.preventDefault();
        event.stopPropagation();
      }, { capture: true });

      this.listen(document, 'visibilitychange', () => this.schedule());
      this.listen(this.motion, 'change', () => {
        if (this.motion.matches && this.pending?.animations) this.showImmediately(this.pending.index);
        this.schedule();
      });
      this.listen(element, 'shopify:block:select', (event) => {
        const index = this.slides.indexOf(event.target.closest('.slideshow__slide'));
        if (index < 0) return;
        this.editing = true;
        this.showImmediately(index);
      });
      this.listen(element, 'shopify:block:deselect', () => {
        this.editing = false;
        this.schedule();
      });

      this.observer = new IntersectionObserver(([entry]) => {
        this.inView = entry.isIntersecting;
        this.schedule();
      });
      this.observer.observe(this.slider);
      this.schedule();
    }

    listen(target, event, callback, options) {
      target?.addEventListener(event, callback, { ...options, signal: this.events.signal });
    }

    disconnect() {
      this.events.abort();
      clearTimeout(this.timer);
      this.observer?.disconnect();
      this.cancelTransition();
      this.element.homepageHero = null;
    }

    prepare(index) {
      const slide = this.slides[index];
      const template = slide.querySelector('template[data-pp-hero-picture]');
      if (template) {
        const picture = template.content.firstElementChild;
        picture.querySelector('img').loading = 'eager';
        template.replaceWith(picture);
      }
      return slide.querySelector('img');
    }

    updateControls() {
      if (this.counter) this.counter.textContent = this.index + 1;
      this.pagination.forEach((button, index) => {
        const active = index === this.index;
        button.classList.toggle('slider-counter__link--active', active);
        if (active) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
      });
      if (this.previous) this.previous.disabled = !this.loop && this.index === 0;
      if (this.next) this.next.disabled = !this.loop && this.index === this.slides.length - 1;
    }

    render() {
      this.slides.forEach((slide, index) => {
        const active = index === this.index;
        slide.toggleAttribute('data-pp-visible', active);
        slide.inert = !active;
        slide.setAttribute('aria-hidden', String(!active));
      });
      this.updateControls();
    }

    neighbor(direction) {
      const index = this.index + direction;
      if (index >= 0 && index < this.slides.length) return index;
      return this.loop ? (index + this.slides.length) % this.slides.length : this.index;
    }

    canAutoplay() {
      const focus = document.activeElement;
      const keyboardFocus = focus !== this.playButton && this.element.contains(focus) &&
        focus.matches(':focus-visible');
      return this.playing && !this.motion.matches && this.inView && !document.hidden &&
        !this.hovering && !this.touch && !keyboardFocus && !this.editing;
    }

    schedule() {
      clearTimeout(this.timer);
      if (this.events.signal.aborted) return;
      const autoplay = this.playing && !this.motion.matches;
      if (this.playButton) {
        this.playButton.disabled = this.motion.matches;
        this.playButton.classList.toggle('slideshow__autoplay--paused', !autoplay);
        this.playButton.setAttribute('aria-label',
          autoplay ? this.playButton.dataset.pauseLabel : this.playButton.dataset.playLabel);
      }
      const canPlay = this.canAutoplay();
      this.slider.setAttribute('aria-live', canPlay ? 'off' : 'polite');
      const next = this.neighbor(1);
      if (!canPlay || this.pending || next === this.index) return;
      this.prepare(next);
      this.timer = setTimeout(() => this.go(next, 1, true), this.interval);
    }

    step(direction) {
      this.go(this.neighbor(direction), direction);
    }

    async go(index, direction, automatic = false) {
      if (this.pending || index === this.index || (automatic && !this.canAutoplay())) return;

      clearTimeout(this.timer);
      const operation = { index };
      this.pending = operation;
      const image = this.prepare(index);
      if (image) await image.decode().catch(() => {});
      if (this.pending !== operation) return;
      if (automatic && !this.canAutoplay()) {
        this.cancelTransition();
        this.schedule();
        return;
      }

      if (!this.motion.matches && !document.hidden && this.inView) {
        const current = this.slides[this.index];
        const incoming = this.slides[index];
        incoming.setAttribute('data-pp-visible', '');
        const distance = 100 * direction * this.rtl;
        const timing = { duration: this.duration, easing: 'cubic-bezier(0.45, 0, 0.55, 1)', fill: 'both' };
        operation.animations = [
          current.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-distance}%)` }], timing),
          incoming.animate([{ transform: `translateX(${distance}%)` }, { transform: 'translateX(0)' }], timing),
        ];
        await Promise.allSettled(operation.animations.map((animation) => animation.finished));
        if (this.pending !== operation) return;
      }

      this.showImmediately(index);
    }

    cancelTransition() {
      this.pending?.animations?.forEach((animation) => animation.cancel());
      this.pending = null;
    }

    showImmediately(index) {
      this.prepare(index);
      if (this.slides[this.index].contains(document.activeElement)) {
        this.element.focus({ preventScroll: true });
      }
      this.index = index;
      if (!this.loop && index === this.slides.length - 1) this.playing = false;
      this.render();
      this.cancelTransition();
      this.element.dispatchEvent(new CustomEvent('slideChanged', {
        detail: { currentPage: index + 1, currentElement: this.slides[index] },
      }));
      this.schedule();
    }

    startSwipe(event) {
      if (event.pointerType === 'mouse' || !event.isPrimary) return;
      this.suppressClickUntil = 0;
      this.touch = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.schedule();
    }

    endSwipe(event) {
      if (event.pointerId !== this.touch?.id) return;
      const horizontal = event.clientX - this.touch.x;
      const vertical = event.clientY - this.touch.y;
      this.touch = null;
      if (event.type === 'pointerup' && Math.abs(horizontal) > Math.max(30, Math.abs(vertical) * 1.5)) {
        this.suppressClickUntil = performance.now() + 400;
        this.step(-Math.sign(horizontal) * this.rtl);
      }
      this.schedule();
    }
  }

  customElements.whenDefined('slideshow-component').then(() => {
    const component = customElements.get('slideshow-component');
    if (component.connectHomepageHero) return;

    // The full-bleed hero uses the usable viewport width, excluding scrollbars.
    const root = document.documentElement;
    const setViewport = () => root.style.setProperty('--pp-hero-viewport', `${root.clientWidth}px`);
    setViewport();
    new ResizeObserver(setViewport).observe(root);

    component.connectHomepageHero = (element) => {
      if (!element.homepageHero) element.homepageHero = new HomepageHero(element);
    };
    document.querySelectorAll(heroSelector).forEach(component.connectHomepageHero);
  });
})();
