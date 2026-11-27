import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import type { BallApi } from './ball';
import type { SportId } from '../data/sports';

gsap.registerPlugin(ScrollTrigger);

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const mobile = matchMedia('(max-width: 991px)'); // tablet + phone share the stacked layout

const $ = <T extends Element = HTMLElement>(sel: string, scope: ParentNode = document) => scope.querySelector<T>(sel);
const $$ = <T extends Element = HTMLElement>(sel: string, scope: ParentNode = document) =>
  Array.from(scope.querySelectorAll<T>(sel));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

let ball: BallApi | null = null;
let lenis: Lenis | null = null;
let activeZone: HTMLElement | null = null;

root.classList.add('motion-ready');
if (!location.hash) scrollTo(0, 0);
gsap.set(root, { '--tint': '#ff6a1f', '--tint-mix': 0 });

/* ---------- Theme (with circular reveal) ---------- */
function initTheme() {
  const buttons = $$<HTMLButtonElement>('[data-theme-toggle]');
  const sync = () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    buttons.forEach((b) => b.setAttribute('aria-label', `Switch to ${next} mode`));
  };
  sync();

  buttons.forEach((btn) =>
    btn.addEventListener('click', () => {
      const next = root.dataset.theme === 'light' ? 'dark' : 'light';
      const apply = () => {
        root.dataset.theme = next;
        try {
          localStorage.setItem('ft-theme', next);
        } catch {}
        sync();
        ball?.setTheme(next);
      };
      if (reduced || !('startViewTransition' in document)) {
        apply();
        return;
      }
      const r = btn.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      document.startViewTransition(apply).ready.then(() => {
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 850, easing: 'cubic-bezier(0.7, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' }
        );
      });
    })
  );
}

/* ---------- Smooth scroll ---------- */
function initLenis() {
  if (reduced) return;
  lenis = new Lenis({ lerp: 0.09 });
  lenis.on('scroll', (l: Lenis) => {
    ScrollTrigger.update();
    ball?.setVelocity(l.velocity);
  });
  gsap.ticker.add((t) => lenis?.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.stop();
}

function initAnchors() {
  $$<HTMLAnchorElement>('a[href^="#"]').forEach((a) =>
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href')!;
      const target = id === '#top' ? document.body : $(id);
      if (!target) return;
      e.preventDefault();
      if (lenis) lenis.scrollTo(id === '#top' ? 0 : target, { duration: 1.6 });
      else target.scrollIntoView();
    })
  );
}

/* ---------- Cursor ---------- */
function initCursor() {
  const cursor = $('.cursor');
  if (!cursor) return;
  if (!finePointer) {
    cursor.remove();
    return;
  }
  const label = $('.cursor_label', cursor);
  const xTo = gsap.quickTo(cursor, 'x', { duration: 0.35, ease: 'power3' });
  const yTo = gsap.quickTo(cursor, 'y', { duration: 0.35, ease: 'power3' });
  addEventListener('pointermove', (e) => {
    xTo(e.clientX);
    yTo(e.clientY);
    cursor.classList.add('is-visible');
  });
  document.documentElement.addEventListener('pointerleave', () => cursor.classList.remove('is-visible'));
  document.addEventListener('pointerover', (e) => {
    const t = (e.target as Element).closest<HTMLElement>('a, button, [data-cursor]');
    const text = t && !t.matches('a, button') ? t.dataset.cursor ?? '' : '';
    cursor.classList.toggle('is-hover', !!t && !text);
    cursor.classList.toggle('has-label', !!text);
    if (label) label.textContent = text;
  });
}

/* ---------- 3D ball ---------- */
async function loadBall(onProgress: (p: number) => void) {
  const canvas = $<HTMLCanvasElement>('#webgl');
  if (!canvas) return;
  try {
    const { createBall } = await import('./ball');
    ball = await createBall(canvas, { reduced, theme: root.dataset.theme ?? 'dark', onProgress });
  } catch (err) {
    console.warn('[field-theory] 3D ball unavailable:', err);
    canvas.remove();
  }
}

function initBallInput() {
  addEventListener('pointermove', (e) => ball?.setPointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1));

  // Hover a sport chip in the hero to preview that ball
  $$<HTMLElement>('[data-preview-sport]').forEach((chip) =>
    chip.addEventListener('pointerenter', () => {
      if (activeZone?.classList.contains('section_hero')) ball?.setSport(chip.dataset.previewSport as SportId);
    })
  );

  // Click / tap the ball to switch sport (ignored after a drag)
  let downX = 0;
  let downY = 0;
  let overBall = false;
  addEventListener('pointerdown', (e) => {
    downX = e.clientX;
    downY = e.clientY;
  });
  addEventListener('click', (e) => {
    if ((e.target as Element).closest('a, button')) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    if (ball?.hit(e.clientX, e.clientY)) ball.next();
  });
  addEventListener('pointermove', (e) => {
    const over = !!ball?.hit(e.clientX, e.clientY) && !(e.target as Element).closest('a, button');
    if (over === overBall) return;
    overBall = over;
    root.classList.toggle('is-over-ball', over);
  });

  // Drag to spin (mouse only, so touch scrolling is untouched)
  const hero = $('.section_hero');
  let dragging = false;
  let lx = 0;
  let ly = 0;
  hero?.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || (e.target as Element).closest('a, button')) return;
    dragging = true;
    lx = e.clientX;
    ly = e.clientY;
  });
  addEventListener('pointermove', (e) => {
    if (!dragging) return;
    ball?.drag(e.clientX - lx, e.clientY - ly);
    lx = e.clientX;
    ly = e.clientY;
  });
  addEventListener('pointerup', () => (dragging = false));
}

/* Sections with data-ball tell the ball where to sit, which sport to wear and how to tint the page */
function initZones() {
  const zones = $$('[data-ball]');
  const apply = (el: HTMLElement) => {
    activeZone = el;
    const raw = (mobile.matches && el.dataset.ballM) || el.dataset.ball || '0,0,0';
    const [x, y, scale] = raw.split(',').map(Number);
    ball?.go({ x, y, scale });
    const sport = el.dataset.sport;
    ball?.cycle(sport === 'cycle');
    if (sport && sport !== 'cycle') ball?.setSport(sport as SportId);
    const tint = el.dataset.tint;
    gsap.to(root, {
      '--tint-mix': tint ? 1 : 0,
      ...(tint ? { '--tint': tint } : {}),
      duration: reduced ? 0 : 1.2,
      ease: 'power2.out',
      overwrite: true,
    });
  };
  zones.forEach((el) =>
    ScrollTrigger.create({
      trigger: el,
      start: el.dataset.zoneStart ?? 'top 50%',
      end: 'bottom 50%',
      onToggle: (self) => self.isActive && apply(el),
    })
  );
  mobile.addEventListener('change', () => activeZone && apply(activeZone));
  return () => {
    if (!activeZone && zones[0]) apply(zones[0]);
  };
}

/* ---------- Section animations ---------- */
function initHero() {
  if (reduced) return;
  const hero = $('.section_hero');
  const [first, second] = $$('.hero_line', hero ?? document);
  const opts = { ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } };
  gsap.to(first, { xPercent: -14, ...opts });
  gsap.to(second, { xPercent: 14, ...opts });
}

function heroIntro() {
  if (reduced) return;
  gsap
    .timeline()
    .to('.hero_title .split_char', { yPercent: 0, rotate: 0, duration: 1.5, ease: 'expo.out', stagger: 0.045 })
    .to('.hero_reveal', { opacity: 1, y: 0, duration: 1.1, ease: 'power3.out', stagger: 0.07 }, 0.45);
}

function initManifesto() {
  if (reduced) return;
  gsap.fromTo(
    '.manifesto_word',
    { opacity: 0.12 },
    {
      opacity: 1,
      ease: 'none',
      stagger: 0.08,
      scrollTrigger: { trigger: '.manifesto_text', start: 'top 80%', end: 'bottom 45%', scrub: true },
    }
  );
}

function initChapters() {
  $$('.sport_chapter').forEach((ch) => {
    const counters = $$('[data-count]', ch);
    const final = (c: HTMLElement) => Number(c.dataset.count).toFixed(Number(c.dataset.decimals ?? 0));
    if (reduced) {
      counters.forEach((c) => (c.textContent = final(c)));
      return;
    }
    const runCounters = () =>
      counters.forEach((c) => {
        const o = { v: 0 };
        const dec = Number(c.dataset.decimals ?? 0);
        gsap.to(o, { v: Number(c.dataset.count), duration: 1.8, ease: 'power3.out', onUpdate: () => (c.textContent = o.v.toFixed(dec)) });
      });

    // Court tilts down into a floor while its lines draw in
    const lines = $$('.court_line', ch);
    gsap.set(lines, { strokeDashoffset: 1 });
    gsap
      .timeline({ scrollTrigger: { trigger: ch, start: 'top 85%', end: 'center 50%', scrub: 1 } })
      .fromTo($('.sport_court', ch), { rotateX: 84, yPercent: 25 }, { rotateX: 60, yPercent: 0, ease: 'none' }, 0)
      .to(lines, { strokeDashoffset: 0, stagger: 0.05, ease: 'none' }, 0);

    gsap.fromTo(
      $('.sport_index', ch),
      { yPercent: 40 },
      { yPercent: -40, ease: 'none', scrollTrigger: { trigger: ch, start: 'top bottom', end: 'bottom top', scrub: true } }
    );

    const reveal = gsap
      .timeline({ paused: true })
      .from($('.sport_title-inner', ch), { yPercent: 105, duration: 1.2, ease: 'expo.out' })
      .from($$('.sport_reveal', ch), { y: 32, opacity: 0, duration: 1, stagger: 0.08, ease: 'power3.out' }, 0.15);
    ScrollTrigger.create({
      trigger: ch,
      start: 'top 60%',
      onEnter: () => {
        reveal.play();
        runCounters();
      },
      onLeaveBack: () => reveal.reverse(),
    });
  });
}

function initMoments() {
  const section = $('.section_moments');
  if (!section || reduced) return;
  const pin = $('.moments_pin', section)!;
  const track = $('.moments_track', section)!;
  const bar = $('.moments_bar', section);
  const cards = $$('.moment_card', section);
  const distance = () => Math.max(0, track.scrollWidth - innerWidth);

  // Cards swing on the Y axis depending on how far they are from the centre of the screen
  const tilt = () => {
    const half = innerWidth / 2;
    const x = Number(gsap.getProperty(track, 'x'));
    cards.forEach((card) => {
      const center = card.offsetLeft + card.offsetWidth / 2 + x;
      const d = gsap.utils.clamp(-1.5, 1.5, (center - half) / half);
      gsap.set(card, { rotateY: d * -34, z: -Math.abs(d) * 180, opacity: 1 - Math.max(0, Math.abs(d) - 1) * 0.8 });
    });
  };

  gsap.to(track, {
    x: () => -distance(),
    ease: 'none',
    onUpdate: tilt,
    scrollTrigger: {
      trigger: pin,
      pin: true,
      start: 'top top',
      end: () => `+=${distance()}`,
      scrub: 1,
      invalidateOnRefresh: true,
      onRefresh: tilt,
      onUpdate: (self) => bar && gsap.set(bar, { scaleX: self.progress }),
    },
  });
  tilt();
}

function initPrograms() {
  const cards = $$('.program_card');
  if (reduced) return;
  cards.forEach((card) =>
    gsap.fromTo(
      card,
      { rotateX: -70, yPercent: 20, opacity: 0, transformPerspective: 1100, transformOrigin: '50% 0%' },
      {
        rotateX: 0,
        yPercent: 0,
        opacity: 1,
        ease: 'power2.out',
        scrollTrigger: { trigger: card, start: 'top 98%', end: 'top 62%', scrub: 1 },
      }
    )
  );
  if (!finePointer) return;
  cards.forEach((card) => {
    const inner = $('.program_inner', card)!;
    const tiltTo = (rotateX: number, rotateY: number) =>
      gsap.to(inner, { rotateX, rotateY, transformPerspective: 900, duration: 0.6, ease: 'power3.out', overwrite: 'auto' });
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      tiltTo(-((e.clientY - r.top) / r.height - 0.5) * 10, ((e.clientX - r.left) / r.width - 0.5) * 6);
    });
    card.addEventListener('pointerleave', () => tiltTo(0, 0));
  });
}

/* Marquee speeds up and flips direction with the scroll */
function initMarquee() {
  const rows = $$('.marquee_row');
  if (!rows.length || reduced) return;
  const items = rows.map((row, i) => ({
    track: $('.marquee_track', row)!,
    group: $('.marquee_group', row)!,
    width: 0,
    x: 0,
    dir: i % 2 ? 1 : -1,
  }));
  const measure = () => items.forEach((it) => (it.width = it.group.offsetWidth));
  measure();
  addEventListener('resize', measure);

  let visible = false;
  new IntersectionObserver(([entry]) => (visible = entry.isIntersecting)).observe($('.section_marquee')!);

  let direction = 1;
  let skew = 0;
  gsap.ticker.add((_, dt) => {
    if (!visible) return;
    const v = lenis?.velocity ?? 0;
    if (v > 0.2) direction = 1;
    else if (v < -0.2) direction = -1;
    const speed = (0.8 + Math.min(Math.abs(v), 60) * 0.15) * (dt / 16.67);
    skew += (gsap.utils.clamp(-12, 12, -v * 0.35) - skew) * 0.12;
    items.forEach((it) => {
      it.x += it.dir * direction * speed;
      if (it.x <= -it.width) it.x += it.width;
      if (it.x > 0) it.x -= it.width;
      gsap.set(it.track, { x: it.x, skewX: skew });
    });
  });
}

function initCta() {
  if (reduced) return;
  gsap.from('.cta_title .split_char', {
    yPercent: 115,
    rotate: 8,
    duration: 1.3,
    ease: 'expo.out',
    stagger: 0.035,
    scrollTrigger: { trigger: '.section_cta', start: 'top 55%', toggleActions: 'play none none reverse' },
  });
}

function initMagnetic() {
  if (!finePointer || reduced) return;
  $$('[data-magnetic]').forEach((el) => {
    const xTo = gsap.quickTo(el, 'x', { duration: 0.9, ease: 'elastic.out(1, 0.4)' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.9, ease: 'elastic.out(1, 0.4)' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - r.left - r.width / 2) * 0.35);
      yTo((e.clientY - r.top - r.height / 2) * 0.35);
    });
    el.addEventListener('pointerleave', () => {
      xTo(0);
      yTo(0);
    });
  });
}

/* ---------- Boot ---------- */
async function boot() {
  initTheme();
  initLenis();
  initAnchors();
  initCursor();

  const preloader = $('.preloader');
  const count = $('.preloader_count');
  const shown = { v: 0 };
  const progress = (p: number) =>
    gsap.to(shown, {
      v: p * 100,
      duration: 0.5,
      ease: 'power2.out',
      overwrite: true,
      onUpdate: () => {
        if (count) count.textContent = String(Math.round(shown.v)).padStart(3, '0');
      },
    });

  if (!reduced) {
    gsap.set('.hero_title .split_char', { yPercent: 115, rotate: 8 });
    gsap.set('.hero_reveal', { opacity: 0, y: 20 });
  }

  progress(0.12);
  await Promise.all([loadBall((p) => progress(0.12 + p * 0.88)), wait(reduced ? 0 : 1300)]);
  progress(1);

  // Pins first so later triggers measure the extra scroll they add
  initMoments();
  initHero();
  initManifesto();
  initChapters();
  initPrograms();
  initMarquee();
  initCta();
  initMagnetic();
  initBallInput();
  const ensureZone = initZones();
  ScrollTrigger.refresh();

  if (preloader && !reduced) {
    await wait(450);
    gsap
      .timeline({ onComplete: () => preloader.remove() })
      .to(preloader, { yPercent: -100, duration: 1.1, ease: 'expo.inOut' })
      .add(() => {
        lenis?.start();
        ensureZone();
        heroIntro();
      }, 0.5);
  } else {
    preloader?.remove();
    ensureZone();
  }
}

boot();
