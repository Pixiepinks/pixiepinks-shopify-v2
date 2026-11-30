(() => {
  'use strict';

  const canvas = document.querySelector('[data-pp-seasonal-snow]');
  if (!canvas || canvas.dataset.initialized) return;
  canvas.dataset.initialized = 'true';

  const context = canvas.getContext('2d');
  if (!context) return;

  const settings = canvas.dataset;
  const mobile = window.matchMedia('(max-width: 749px)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const heroSelector = '#MainContent slideshow-component.pp-home-hero';
  const dateFormat = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Colombo',
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const random = (min, max) => min + Math.random() * (max - min);
  const percentage = (value) => Math.min(1, Math.max(0.05, Number(value) / 100));
  const speed = percentage(settings.speed);
  const size = percentage(settings.size);
  const opacity = percentage(settings.opacity);

  let hero;
  let inView = false;
  let width = 0;
  let height = 0;
  let particles = [];
  let sprites;
  let animation = 0;
  let previousTime = 0;
  let scheduleTimer;

  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
  }

  const scheduled = settings.schedule === 'true' && settings.editor !== 'true';
  const validRange = validDate(settings.start) && validDate(settings.end) && settings.start <= settings.end;

  function withinSeason() {
    if (!scheduled) return true;
    if (!validRange) return false;
    const parts = Object.fromEntries(dateFormat.formatToParts(new Date()).map(({ type, value }) => [type, value]));
    const today = parts.year + '-' + parts.month + '-' + parts.day;
    return today >= settings.start && today <= settings.end;
  }

  function makeSprite(crystal) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 48;
    const brush = sprite.getContext('2d');
    brush.shadowColor = 'rgba(69, 79, 105, 0.46)';
    brush.shadowBlur = 6;
    brush.shadowOffsetY = 2;
    brush.translate(24, 24);
    if (crystal) {
      brush.strokeStyle = '#fff';
      brush.lineWidth = 2.5;
      brush.lineCap = 'round';
      brush.beginPath();
      for (let arm = 0; arm < 6; arm += 1) {
        brush.moveTo(0, 0);
        brush.lineTo(0, -15);
        brush.moveTo(-4, -11);
        brush.lineTo(0, -7);
        brush.lineTo(4, -11);
        brush.rotate(Math.PI / 3);
      }
      brush.stroke();
    } else {
      brush.fillStyle = '#fff';
      brush.beginPath();
      brush.arc(0, 0, 11, 0, 2 * Math.PI);
      brush.fill();
    }
    return sprite;
  }

  function makeParticle(spreadAcrossCanvas) {
    const depth = Math.random();
    return {
      x: random(0, width),
      y: spreadAcrossCanvas ? random(0, height) : random(-32, -12),
      diameter: (2 + depth * 5) * (0.6 + size),
      alpha: opacity * random(0.35, 1),
      fall: (9 + depth * 13) * (0.65 + speed * 2),
      drift: random(-4, 4),
      phase: random(0, 2 * Math.PI),
      sway: random(2, 10),
      frequency: random(0.4, 1),
      sprite: depth > 0.8 ? sprites[1] : sprites[0],
    };
  }

  function draw(time) {
    const elapsed = previousTime ? Math.min((time - previousTime) / 1000, 0.05) : 0;
    previousTime = time;
    context.clearRect(0, 0, width, height);

    for (const flake of particles) {
      flake.phase += flake.frequency * elapsed;
      flake.x += (flake.drift + Math.sin(flake.phase) * flake.sway) * elapsed;
      flake.y += flake.fall * elapsed;
      if (flake.y > height + 12) Object.assign(flake, makeParticle(false));
      if (flake.x < -12) flake.x = width + 12;
      if (flake.x > width + 12) flake.x = -12;

      context.globalAlpha = flake.alpha;
      const radius = flake.diameter / 2;
      context.drawImage(flake.sprite, flake.x - radius, flake.y - radius, flake.diameter, flake.diameter);
    }
    animation = requestAnimationFrame(draw);
  }

  function stop() {
    if (animation) cancelAnimationFrame(animation);
    animation = 0;
    previousTime = 0;
    canvas.hidden = true;
  }

  function sync() {
    clearTimeout(scheduleTimer);
    if (scheduled && validRange && !document.hidden) {
      // Colombo midnight falls on a UTC minute boundary.
      scheduleTimer = setTimeout(sync, 60000 - (Date.now() % 60000) + 50);
    }

    const deviceEnabled = mobile.matches ? settings.mobile !== 'false' : settings.desktop !== 'false';
    if (
      document.hidden || reducedMotion.matches || !deviceEnabled || !withinSeason() ||
      (settings.ppSeasonalSnow === 'hero' && (!hero || !inView))
    ) {
      stop();
      return;
    }

    canvas.hidden = false;
    const nextWidth = canvas.clientWidth;
    const nextHeight = canvas.clientHeight;
    if (!nextWidth || !nextHeight) {
      stop();
      return;
    }

    const ratio = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(2400000 / (nextWidth * nextHeight)));
    const bitmapWidth = Math.max(1, Math.floor(nextWidth * ratio));
    const bitmapHeight = Math.max(1, Math.floor(nextHeight * ratio));
    if (canvas.width !== bitmapWidth || canvas.height !== bitmapHeight) {
      canvas.width = bitmapWidth;
      canvas.height = bitmapHeight;
    }
    context.setTransform(bitmapWidth / nextWidth, 0, 0, bitmapHeight / nextHeight, 0, 0);

    const maxParticles = mobile.matches ? 80 : 150;
    const areaScale = Math.min(1, Math.max(0.35, nextWidth * nextHeight / (mobile.matches ? 300000 : 850000)));
    const count = Math.ceil(maxParticles * percentage(settings.density) * areaScale);

    if (width !== nextWidth || height !== nextHeight || particles.length !== count) {
      width = nextWidth;
      height = nextHeight;
      if (!sprites) sprites = [makeSprite(false), makeSprite(true)];
      particles = Array.from({ length: count }, () => makeParticle(true));
    }
    if (!animation) animation = requestAnimationFrame(draw);
  }

  const intersection = new IntersectionObserver(([entry]) => {
    if (entry.target !== hero) return;
    inView = entry.isIntersecting;
    sync();
  });
  const resize = new ResizeObserver(sync);

  function bindHero(excludedSection) {
    const nextHero = Array.from(document.querySelectorAll(heroSelector))
      .find((element) => !excludedSection?.contains(element));
    if (nextHero !== hero) {
      intersection.disconnect();
      resize.disconnect();
      stop();
      hero = nextHero;
      inView = false;
      if (hero) {
        hero.append(canvas);
        resize.observe(hero);
        intersection.observe(hero);
      } else {
        document.body.append(canvas);
      }
    }
    sync();
  }

  mobile.addEventListener('change', sync);
  reducedMotion.addEventListener('change', sync);
  window.addEventListener('resize', sync, { passive: true });
  window.addEventListener('pageshow', sync);
  document.addEventListener('visibilitychange', sync);

  if (settings.ppSeasonalSnow === 'hero') {
    if (settings.editor === 'true') {
      document.addEventListener('shopify:section:load', () => bindHero());
      document.addEventListener('shopify:section:unload', (event) => bindHero(event.target));
      document.addEventListener('shopify:section:reorder', () => bindHero());
    }
    bindHero();
  } else {
    sync();
  }
})();
