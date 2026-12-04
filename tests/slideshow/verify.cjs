// Renders the real section with temporary banner data and runs the actual theme scripts in Chromium.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { createRequire } = require('node:module');
const requireFixture = createRequire(path.join(__dirname, '../badges/package.json'));
const { Liquid } = requireFixture('liquidjs');
const { chromium } = requireFixture('playwright');

const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const section = read('sections/slideshow.liquid');
const schema = JSON.parse(section.match(/{% schema %}([\s\S]*?){% endschema %}/)[1]);
const defaults = Object.fromEntries(schema.settings.map((setting) => [setting.id, setting.default]));
const locale = JSON.parse(read('locales/en.default.json').replace(/^\/\*[\s\S]*?\*\//, ''));
const engine = new Liquid();
const escape = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
engine.registerTag('schema', {
  parse(_token, tokens) {
    while (tokens.length) {
      if (tokens.shift().name === 'endschema') break;
    }
  },
  render() { return ''; },
});
engine.registerTag('style', {
  parse(_token, remain) {
    this.tokens = [];
    while (remain.length) {
      const token = remain.shift();
      if (token.name === 'endstyle') break;
      this.tokens.push(token);
    }
    this.templates = this.liquid.parser.parseTokens(this.tokens);
  },
  *render(ctx) { return '<style>' + (yield this.liquid.renderer.renderTemplates(this.templates, ctx)) + '</style>'; },
});
engine.registerTag('render', {
  parse(token) { this.name = token.args.replaceAll("'", ''); },
  render() { return fs.readFileSync(path.join(root, 'snippets', this.name + '.liquid'), 'utf8'); },
});
engine.registerFilter('t', (key) => key.split('.').reduce((value, part) => value?.[part], locale) || key);
engine.registerFilter('asset_url', (asset) => '/assets/' + asset);
engine.registerFilter('stylesheet_tag', (url) => '<link rel="stylesheet" href="' + escape(url) + '">');
engine.registerFilter('image_url', (image) => image.url);
engine.registerFilter('image_tag', (url, ...args) => {
  const { loading, fetchpriority, alt } = Object.fromEntries(args.filter(Array.isArray));
  return `<img src="${escape(url)}" loading="${loading}" fetchpriority="${fetchpriority}" alt="${escape(alt)}">`;
});

function bannerImage(number, mobile) {
  return {
    url: `/banner/${number}-${mobile ? 'mobile' : 'desktop'}.svg`,
    width: mobile ? 1080 : 1920,
    height: mobile ? 1080 : 700,
    aspect_ratio: mobile ? 1 : 1920 / 700,
    alt: 'Fixture banner ' + number,
  };
}

async function render(url) {
  const count = Number(url.searchParams.get('slides')) || 10;
  const settings = { ...defaults, show_text_below: false };
  for (const key of ['auto_rotate', 'pp_loop', 'pp_hover_pause', 'pp_show_arrows',
    'pp_show_pagination', 'pp_show_play_pause', 'show_text_below']) {
    if (url.searchParams.has(key)) settings[key] = url.searchParams.get(key) === 'true';
  }
  settings.slider_visual = url.searchParams.get('pagination') || 'dots';
  const blocks = Array.from({ length: count }, (_, index) => ({
    id: 'fixture-' + (index + 1),
    shopify_attributes: `data-block-id="fixture-${index + 1}"`,
    settings: {
      image: bannerImage(index + 1, false), mobile_image: bannerImage(index + 1, true),
      heading: '', subheading: '', heading_size: 'h1', button_label: '',
      box_align: 'middle-center', color_scheme: 'scheme-1', image_overlay_opacity: 0,
    },
  }));
  const markup = await engine.parseAndRender(section, {
    request: { page_type: url.searchParams.get('page') || 'index', design_mode: true },
    section: { id: 'fixture', blocks, settings },
    settings: {},
  });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>PixiePinks slideshow test fixture</title>
    <link rel="stylesheet" href="/assets/base.css">
    <link rel="stylesheet" href="/assets/pp-design-system.css">
    <style>
      :root{--font-body-family:Arial,sans-serif;--font-heading-family:Georgia,serif;--color-foreground:65,34,58;--color-background:255,255,255;font-size:62.5%}
      body{margin:0;font:1.6rem Arial,sans-serif;color:#4a2b43;background:#fff8fb}
      .masthead{text-align:center;background:white;padding:12px;color:#63274c}
      .masthead b{font:26px Georgia,serif}.masthead small{display:block;font-size:11px}
      .after{text-align:center;margin:24px;font:24px Georgia,serif;min-height:140vh}
    </style>
    <script src="/assets/global.js" defer></script>
  </head><body><header class="masthead"><b>PixiePinks</b><small>LOCAL SLIDESHOW PREVIEW · FIXTURE ARTWORK</small></header>
  <main><section id="shopify-section-fixture">${markup}</section><div class="after">Gift Packs Gallery</div></main></body></html>`;
}

function artwork(number, mobile) {
  const image = bannerImage(number, mobile);
  const { width, height } = image;
  const pink = number % 2 ? '#eed1eb' : '#f2b5cf';
  const text = number === 1 ? 'Little joys, big smiles' : number === 10 ? 'A gift for every little joy' : 'Find their new favourite';
  const center = width / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
    <rect width="100%" height="100%" fill="${pink}"/>
    <circle cx="${width * 0.11}" cy="${height * 0.12}" r="${height * 0.24}" fill="#ffffff" opacity=".36"/>
    <circle cx="${width * 0.89}" cy="${height * 0.87}" r="${height * 0.28}" fill="#fff0f8" opacity=".7"/>
    <text x="${center}" y="${height * 0.38}" text-anchor="middle" fill="#803a69" font-family="Arial,sans-serif" font-size="${mobile ? 26 : 24}" letter-spacing="4">PIXIEPINKS · BANNER ${number}</text>
    <text x="${center}" y="${height * 0.55}" text-anchor="middle" fill="#4f2548" font-family="Georgia,serif" font-size="${mobile ? 72 : 110}">${text}</text>
    <text x="${center}" y="${height * 0.69}" text-anchor="middle" fill="#683c5d" font-family="Arial,sans-serif" font-size="${mobile ? 28 : 27}">Slideshow transition preview</text>
  </svg>`;
}

async function main() {
  assert.equal(schema.max_blocks, 10);
  assert.equal(schema.blocks[0].limit, undefined);
  for (const [key, value] of Object.entries({
    auto_rotate: true, change_slides_speed: 5, pp_transition_duration: 600, pp_loop: true,
    pp_hover_pause: true, pp_show_arrows: true, pp_show_pagination: true, pp_show_play_pause: true,
  })) assert.equal(defaults[key], value);

  const server = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      if (url.pathname.startsWith('/assets/')) {
        const file = path.basename(url.pathname);
        response.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : 'text/css');
        response.end(read('assets/' + file));
      } else if (url.pathname.startsWith('/banner/')) {
        const [, number, device] = url.pathname.match(/(\d+)-(mobile|desktop)/);
        response.setHeader('Content-Type', 'image/svg+xml');
        response.end(artwork(Number(number), device === 'mobile'));
      } else if (url.pathname === '/favicon.ico') {
        response.writeHead(204).end();
      } else {
        response.setHeader('Content-Type', 'text/html; charset=utf-8');
        response.end(await render(url));
      }
    } catch (error) {
      response.writeHead(500).end(String(error.stack));
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox'] });
  const base = 'http://127.0.0.1:' + server.address().port;
  const output = process.env.SLIDESHOW_PREVIEW_DIR;
  if (output) fs.mkdirSync(output, { recursive: true });
  const errors = [];
  const open = async (query, options = {}, mockClock = false) => {
    const page = await browser.newPage(options);
    if (mockClock) await page.clock.install();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.addInitScript(() => {
      window.changes = [];
      window.transitions = [];
      document.addEventListener('DOMContentLoaded', () => {
        const hero = document.querySelector('slideshow-component');
        hero.addEventListener('slideChanged', (event) => window.changes.push(event.detail.currentPage));
      });
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, timing) {
        if (this.classList.contains('slideshow__slide')) window.transitions.push({ id: this.id, frames, timing });
        return animate.call(this, frames, timing);
      };
    });
    await page.goto(base + query);
    await page.locator('[data-pp-hero-ready]').waitFor();
    await page.waitForFunction(() => {
      const hero = document.querySelector('slideshow-component').homepageHero;
      return hero.inView || hero.slides.length < 2;
    });
    return page;
  };
  const active = (page, number) => page.waitForFunction((index) => {
    const slide = document.querySelector('#Slide-fixture-' + index);
    return slide?.getAttribute('aria-hidden') === 'false';
  }, number);
  const arrow = (page, name) => page.locator('button[name=' + name + ']');
  const controls = (page) => page.locator('button.slider-counter__link');

  try {
    for (const [count, width] of [[1, 390], [2, 1440], [5, 768], [6, 320], [10, 1440], [10, 320]]) {
      console.log("Checking", count, "slides at", width, "px");
      const mobile = width < 750;
      const page = await open('?slides=' + count + '&auto_rotate=false', {
        viewport: { width, height: 800 }, hasTouch: mobile, isMobile: mobile,
      });
      await active(page, 1);
      assert.equal(await page.locator('.slideshow__slide').count(), count);
      assert.equal(await page.locator('.slideshow__slide[inert]').count(), count - 1);
      assert.equal(await page.locator('.slideshow__slide img').count(), 1);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.equal(await controls(page).count(), count === 1 ? 0 : count);
      const first = page.locator('#Slide-fixture-1');
      const image = await first.locator('img').evaluate((element) => element.currentSrc);
      assert(image.endsWith(mobile ? '-mobile.svg' : '-desktop.svg'));
      const geometry = await page.locator('.slideshow.banner').boundingBox();
      assert(Math.abs(geometry.height - width * (mobile ? 1 : 700 / 1920)) < 2, JSON.stringify(geometry));

      if (count > 1) {
        await arrow(page, 'previous').click();
        await active(page, count);
        assert.equal(await controls(page).nth(count - 1).getAttribute('aria-current'), 'true');
        let transitions = await page.evaluate(() => window.transitions);
        assert.equal(transitions[1].frames[0].transform, 'translateX(-100%)');
        if (output && count === 10) {
          await page.screenshot({ path: path.join(output, mobile ? 'mobile.jpg' : 'desktop.jpg'), quality: 88 });
        }
        await arrow(page, 'next').click();
        await active(page, 1);
        transitions = await page.evaluate(() => window.transitions);
        assert.equal(transitions[3].frames[0].transform, 'translateX(100%)');
        for (const transition of transitions) assert.equal(transition.timing.duration, 600);
        assert.deepEqual(await page.evaluate(() => window.changes), [count, 1]);
        assert.equal(await page.locator('.slideshow').evaluate((slider) => slider.scrollLeft), 0);
      } else {
        assert.equal(await arrow(page, 'next').count(), 0);
        assert.equal(await page.evaluate(() => window.transitions.length), 0);
      }
      await page.close();
    }

    console.log('Checking three autoplay cycles and interaction pauses');
    const page = await open('?pp_hover_pause=true', {}, true);
    const advance = async (expected) => {
      await page.clock.fastForward(5000);
      await active(page, expected);
    };
    const expected = Array.from({ length: 30 }, (_, i) => ((i + 1) % 10) + 1);
    for (const slide of expected) await advance(slide);
    assert.deepEqual(await page.evaluate(() => window.changes), expected);

    await page.clock.fastForward(4800);
    assert.equal(await page.evaluate(() => window.changes.length), 30);
    await page.locator('.slideshow').hover();
    await page.clock.fastForward(25000);
    await active(page, 1);
    await page.mouse.move(1, 1);
    await advance(2);

    const play = page.locator('.slideshow__autoplay');
    await play.click();
    await page.mouse.move(1, 1);
    await page.clock.fastForward(25000);
    await active(page, 2);
    await play.click();
    await page.mouse.move(1, 1);
    await advance(3);

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.clock.fastForward(25000);
    await active(page, 3);
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await advance(4);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForFunction(() => !document.querySelector('slideshow-component').homepageHero.inView);
    await page.clock.fastForward(25000);
    await active(page, 4);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForFunction(() => {
      const hero = document.querySelector('slideshow-component').homepageHero;
      return hero.inView || hero.slides.length < 2;
    });
    await advance(5);

    await arrow(page, 'next').evaluate((button) => {
      for (let click = 0; click < 20; click++) button.click();
    });
    await active(page, 6);
    await page.waitForFunction(() => document.querySelectorAll('[data-pp-visible]').length === 1);
    assert.equal(await page.evaluate(() => window.changes.length), 35);

    await page.locator('#Slide-fixture-10').evaluate((block) =>
      block.dispatchEvent(new CustomEvent('shopify:block:select', { bubbles: true })));
    await active(page, 10);
    await page.clock.fastForward(25000);
    await active(page, 10);
    await page.locator('#Slide-fixture-10').evaluate((block) =>
      block.dispatchEvent(new CustomEvent('shopify:block:deselect', { bubbles: true })));
    await advance(1);
    await page.evaluate(async () => {
      const oldSection = document.getElementById('shopify-section-fixture');
      const markup = await (await fetch('?slides=6')).text();
      const fixture = new DOMParser().parseFromString(markup, 'text/html');
      const replacement = fixture.getElementById('shopify-section-fixture');
      replacement.querySelector('slideshow-component').addEventListener('slideChanged', (event) => {
        window.changes.push(event.detail.currentPage);
      });
      oldSection.replaceWith(replacement);
      replacement.dispatchEvent(new CustomEvent('shopify:section:load', { bubbles: true }));
    });
    assert.equal(await page.locator('.slideshow__slide').count(), 6);
    await page.waitForFunction(() => {
      const hero = document.querySelector('slideshow-component').homepageHero;
      return hero.inView || hero.slides.length < 2;
    });
    const beforeReload = await page.evaluate(() => window.changes.length);
    await advance(2);
    assert.equal(await page.evaluate(() => window.changes.length), beforeReload + 1);
    await page.close();

    const mobile = await open('?auto_rotate=false', {
      viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
    });
    const session = await mobile.context().newCDPSession(mobile);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 350, y: 230 }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 170, y: 228 }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await active(mobile, 2);
    await mobile.close();

    const reduced = await open('?pp_loop=false&pp_show_arrows=false&pp_show_play_pause=false', { reducedMotion: 'reduce' });
    assert.equal(await arrow(reduced, 'next').count(), 0);
    assert.equal(await reduced.locator('.slideshow__autoplay').count(), 0);
    await controls(reduced).nth(9).focus();
    await reduced.keyboard.press('ArrowRight');
    await active(reduced, 2);
    await controls(reduced).nth(9).click();
    await active(reduced, 10);
    await reduced.keyboard.press('ArrowRight');
    await active(reduced, 10);
    assert.equal(await reduced.evaluate(() => window.transitions.length), 0);
    await reduced.close();
    assert.deepEqual(errors, []);
    console.log('Passed 1, 2, 5, 6 and 10 slides; desktop, tablet and mobile; both wrap directions; 30 autoplay transitions; fresh intervals; hover/play/tab/offscreen pauses; rapid clicks; editor selection and replacement; real touch input; keyboard; reduced motion; image deferral; and no console errors.');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
