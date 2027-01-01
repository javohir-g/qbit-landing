/* q.bit landing v6: scroll scenes in the oryzo.ai manner.
   Two modes. "cine" (room enough, motion welcome): sections with data-scene are pinned. The scroll position only decides
   which scene and which step of it is on; style.css plays the way from one to the next. So wherever the page stops, it
   shows a finished frame. Otherwise (phone on its side, reduced motion, no script) the same markup is a plain page.
   ?plain forces the plain page, ?no3d keeps the picture instead of the live station, ?still switches transitions and the
   magnet off (screenshots), ?nosnap only the magnet. */
(function () {
  'use strict';
  var doc = document.documentElement, QB = (window.QB = window.QB || {});
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var Q = new URLSearchParams(location.search), STILL = Q.has('still');
  var mq = matchMedia('(min-width: 320px) and (min-height: 480px) and (prefers-reduced-motion: no-preference)'), cine = false;   // same rule as in the page's head
  function mode() { cine = mq.matches && !Q.has('plain'); doc.classList.toggle('cine', cine); }
  doc.classList.add('js'); if (STILL) doc.classList.add('still');
  mode();

  /* ---------------------------------------------------------------- headings split into words / letters */
  function plainText(node) {
    var s = '';
    node.childNodes.forEach(function (n) {
      if (n.nodeType === 3) s += n.textContent; else if (n.tagName === 'BR') s += ' '; else s += plainText(n) + (n.classList.contains('ln') ? ' ' : '');
    });
    return s;
  }
  function split(el) {
    var letters = el.dataset.split === 'letters', i = 0, label = plainText(el).replace(/\s+/g, ' ').trim();
    function piece(cls, text) { var n = document.createElement('span'); n.className = cls; if (text) { n.textContent = text; n.style.setProperty('--i', i++); } return n; }
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 1) { if (n.tagName !== 'BR') walk(n); return; }
        var frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(function (tok) {
          if (!tok) return;
          if (/^\s+$/.test(tok)) { frag.appendChild(document.createTextNode(' ')); return; }
          var w = piece('w', letters ? '' : tok);
          if (letters) Array.from(tok).forEach(function (ch) { w.appendChild(piece('ch', ch)); });
          frag.appendChild(w);
        });
        node.replaceChild(frag, n);
      });
    })(el);
    if (/^H\d$/.test(el.tagName)) { el.setAttribute('aria-label', label); $$('.w', el).forEach(function (w) { w.setAttribute('aria-hidden', 'true'); }); }
  }
  $$('[data-split]').forEach(split);

  /* ---------------------------------------------------------------- reveal on enter */
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    $$('[data-reveal]').forEach(function (el) { io.observe(el); });
  } else $$('[data-reveal]').forEach(function (el) { el.classList.add('in'); });

  /* ---------------------------------------------------------------- the type chips drift in three rows */
  $$('.chips').forEach(function (box) {
    var kids = $$('span', box), n = 3, per = Math.ceil(kids.length / n);
    box.textContent = '';
    for (var r = 0; r < n; r++) {
      var row = document.createElement('div'); row.className = 'chips-row';
      [0, 1].forEach(function (copy) { kids.slice(r * per, (r + 1) * per).forEach(function (k) { var c = k.cloneNode(true); if (copy) c.setAttribute('aria-hidden', 'true'); row.appendChild(c); }); });
      box.appendChild(row);
    }
  });

  /* ---------------------------------------------------------------- scenes
     hero and say share the stage and have one switch (second()). The others, in page order: from - where the scene comes on,
     next - the scene that lies on top of it and takes over, parts - the scroll length of its steps, n - the step that is on. */
  var intro = $('.intro'), hero = { el: $('.hero') }, say = { el: $('.say') }, next = false;
  var scenes = $$('[data-scene]').filter(function (el) { return !intro.contains(el); }).map(function (el) { return { el: el, name: el.dataset.scene, pin: $('.pin', el), bar: $('.bar b', el), n: -1, on: null, past: null }; });
  var S = {}; scenes.forEach(function (s) { S[s.name] = s; });
  var film = { head: $('.film-head'), word: $('.film-word'), kick: $('.film-kicker'), frame: $('.film-frame'), steps: $$('.film-step'), thumbs: $$('.film-thumb') };
  var feat = { items: $$('.feat-item'), fig: $('.feat-fig'), mark: $('.feat-mark') };
  var shelf = { track: $('.shelf-track'), panels: $$('.panel'), stops: [0] };
  var navs = $$('.top-nav a').map(function (a) { return { a: a, el: $(a.getAttribute('href')) }; }), navOn = null;
  var secs = [], side = $('.side'), hint = $('.hint'), vh = innerHeight, vw = innerWidth, room = 1, run = 0, lastY = scrollY, way = 0, queued = false, place = null;

  var SET = {
    film: function (s, n) {                                // 0 = the heading alone, then the steps
      var last = film.steps.length, k = Math.max(0, n - 1), gap = vw * 0.012, tw = film.thumbs[0].offsetWidth, side1 = film.frame.offsetWidth / 2 + gap + tw / 2;
      s.el.classList.toggle('go', n > 0); s.el.classList.toggle('last', n === last);
      film.steps.forEach(function (el, i) { el.classList.toggle('on', i === k); el.style.setProperty('--d', clamp(i - k, -1, 1)); });
      film.thumbs.forEach(function (el, i) {               // the neighbours wait beside the frame
        var d = i - k, a = Math.abs(d), x = a ? (d < 0 ? -1 : 1) * (side1 + (a - 1) * (tw + gap)) : 0;
        el.style.transform = 'translate(-50%, -50%) translateX(' + x.toFixed(1) + 'px)'; el.style.opacity = a ? 0.7 : 0;
      });
    },
    feat: function (s, n) {
      var li = feat.items[n];
      feat.items.forEach(function (el, i) { el.classList.toggle('on', i === n); });
      feat.mark.style.transform = 'translate(' + (li.dataset.x * feat.fig.offsetWidth).toFixed(1) + 'px,' + (li.dataset.y * feat.fig.offsetHeight).toFixed(1) + 'px)';
      if (!STILL && s.on && feat.mark.animate) feat.mark.firstElementChild.animate([{ transform: 'scale(1.6)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 700, delay: 250, easing: 'ease-out', fill: 'backwards' });
    },
    flip: function (s, n) { s.el.classList.toggle('lit', n > 0); },
    shelf: function (s, n) { shelf.track.style.transform = 'translate3d(' + -shelf.stops[n] + 'px,0,0)'; }
  };
  function equal(n) { for (var a = []; n--;) a.push(1); return a; }

  function measure() {
    vw = doc.clientWidth; vh = cine ? $('.pin').offsetHeight : innerHeight;      // the pin is 100svh: a phone's address bar does not change it
    film.word.style.fontSize = film.word.style.marginTop = ''; $$('[data-fit]').forEach(function (el) { el.style.fontSize = ''; });
    if (cine) {
      $$('[data-fit]').forEach(function (el) { el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * el.parentNode.clientWidth / el.scrollWidth).toFixed(2) + 'px'; });   // one word across the whole column
      // the heading of the film is laid out at its big size and scaled DOWN into the small title: scaling a small word up blurs it
      var cs = getComputedStyle(film.word), mt = cs.marginTop, pad = film.head.offsetLeft, k = (vw - pad * 2) / film.word.offsetWidth, mid = (vh - film.word.offsetHeight * k) / 2;
      film.word.style.fontSize = (parseFloat(cs.fontSize) * k).toFixed(2) + 'px'; film.word.style.marginTop = mt;
      film.head.style.setProperty('--ws', (1 / k).toFixed(5)); film.head.style.setProperty('--wy', (mid - film.head.offsetTop - film.word.offsetTop).toFixed(1) + 'px');
      film.head.style.setProperty('--ky', (mid - film.kick.offsetHeight * 1.35 - film.head.offsetTop).toFixed(1) + 'px');
      // the big word of the modules: in a wide and low window smaller than the column, so that the line above it stays clear of the header
      var top = $('.top'), block = $('.flip-block'), word = $('.flip-word'), fit = ((vh / 2 - top.offsetHeight + parseFloat(getComputedStyle(top).paddingBottom) - 10) / 0.54 - block.offsetHeight + word.offsetHeight) / word.offsetHeight;
      if (fit < 1) word.style.fontSize = (parseFloat(word.style.fontSize) * fit).toFixed(2) + 'px';
      var line = $('.flip-kicker').getBoundingClientRect(); S.flip.el.style.setProperty('--line', (line.top + line.height / 2 - S.flip.el.querySelector('.pin').getBoundingClientRect().top).toFixed(1) + 'px');
      // the shelf stops where a panel is in the middle; a panel that was whole at the stop before needs none of its own
      var end = shelf.track.scrollWidth - vw; shelf.stops = [0];
      shelf.panels.forEach(function (p) {
        var at = shelf.stops[shelf.stops.length - 1], x = Math.round(clamp(p.offsetLeft + p.offsetWidth / 2 - vw / 2, 0, end));
        if (p.offsetLeft + p.offsetWidth > at + vw + 2 || p.offsetLeft < at) shelf.stops.push(x);
      });
    } else shelf.track.style.transform = '';
    var box = function (s) { var r = s.el.getBoundingClientRect(); s.top = r.top + scrollY; s.h = r.height; s.span = Math.max(1, s.h - vh); };
    [hero, say].concat(scenes).forEach(box);
    scenes.forEach(function (s, i) {
      var before = scenes[i - 1], over = before && s.top <= before.top + before.span + 2;
      s.next = null; if (over) before.next = s;
      s.over = over; s.from = over ? s.top : s.top - vh * 0.72;
      s.parts = s.name === 'film' ? [25].concat(film.steps.map(function () { return 55; })) : s.name === 'flip' ? [40, 60] : equal(s.name === 'feat' ? feat.items.length : s.name === 'shelf' ? shelf.stops.length : 1);
      s.lead = s.name === 'film' ? 25 : 0; s.sum = s.parts.reduce(function (a, b) { return a + b; }); s.n = -1;
    });
    say.over = cine;
    secs = $$('main section').map(function (el) { var r = el.getBoundingClientRect(); return { el: el, scene: S[el.dataset.scene] || (el === say.el ? say : null), top: r.top + scrollY, h: r.height, bottom: r.bottom + scrollY, tone: el.dataset.tone || '' }; });
    navs.forEach(function (n) { var s = S[n.el.dataset.scene]; n.top = n.el.getBoundingClientRect().top + scrollY - (cine && s && s.over ? 0 : vh * 0.5); });
    room = Math.max(1, doc.scrollHeight - innerHeight); run = innerHeight - side.offsetHeight - side.offsetTop * 2;
  }

  function second(y) {                                     // first screen <-> second screen: a single notch of the wheel is enough, either way
    var on = next, lip = vh * 0.05;
    if (y >= say.top) on = true; else if (y < 3) on = false; else if (way > 0 && y > lip) on = true; else if (way < 0 && y < say.top - lip) on = false;
    if (on !== next) { next = on; intro.classList.toggle('next', on); }
    QB.second = on; QB.drift = clamp((y - say.top) / say.span, 0, 1); QB.away = y > say.top + say.h;
    if (QB.poke) QB.poke();
  }

  function frame() {
    queued = false;
    var y = scrollY, pinned = false, i; if (y !== lastY) way = y > lastY ? 1 : -1; lastY = y;
    if (cine) {
      if (y > 40) open(true);
      second(y); pinned = y < say.top + say.span * 0.9;
      scenes.forEach(function (s) {
        var on = y >= s.from, past = y >= (s.next ? s.next.top : s.top + s.h), q = clamp((y - s.top) / s.span, 0, 0.9999) * s.sum, t = q, n = 0;
        if (on !== s.on) s.el.classList.toggle('on', s.on = on);
        if (past !== s.past) s.el.classList.toggle('past', s.past = past);
        while (t >= s.parts[n] && n < s.parts.length - 1) t -= s.parts[n++];
        if (n !== s.n) { s.n = n; if (SET[s.name]) SET[s.name](s, n); }
        if (s.bar && on && !past) s.bar.style.transform = 'scaleX(' + clamp((q - s.lead) / (s.sum - s.lead), 0, 1).toFixed(4) + ')';
        if (y > s.top - 4 && y < s.top + s.span * (s.next ? 1 : 0.9)) pinned = true;
        if (s.name === 'shelf') s.el.classList.toggle('held', y > s.top - 4 && y < s.top + s.span + 4);
      });
    }
    // the header takes the tone of what is under it, the menu marks the section, the side tab is the scroll thumb
    var probe = y + 40, tone = ''; for (i = 0; i < secs.length; i++) if (probe >= secs[i].top && probe < secs[i].bottom) tone = secs[i].tone;
    if (cine && S.flip.n > 0 && S.flip.on && probe < S.flip.top + S.flip.h) tone = 'ink';
    if (doc.dataset.tone !== tone) doc.dataset.tone = tone;
    var cur = null; for (i = 0; i < navs.length; i++) if (navs[i].top <= y + 1) cur = navs[i];
    if (cur !== navOn) { if (navOn) navOn.a.removeAttribute('aria-current'); if (cur) cur.a.setAttribute('aria-current', 'true'); navOn = cur; }
    doc.classList.toggle('scrolled', cine ? next : y > vh * 0.6);
    if (cine && next) side.style.transform = 'translateY(' + (y / room * run).toFixed(1) + 'px)';
    hint.classList.toggle('on', pinned); doc.classList.toggle('pinned', pinned);
    place = null;                                          // what is on the screen and how far through it, for relayout()
    secs.forEach(function (s) { var mid = y + vh / 2; if (s.top <= (s.scene && s.scene.over ? y + 1 : mid) && s.bottom > mid) place = { el: s.el, p: cine && s.scene ? clamp((y - s.top) / s.scene.span, 0, 0.98) : (mid - s.top) / s.h }; });
  }
  function kick() { if (!queued) { queued = true; requestAnimationFrame(frame); } }
  function again() { measure(); kick(); }
  addEventListener('scroll', kick, { passive: true });
  function relayout() {                                    // a turned phone, another window size: the new layout at the same place of the text
    var was = cine, at = place, s; mode();
    if (was === cine && doc.clientWidth === vw) { if (!cine) return again(); if ($('.pin').offsetHeight === vh) return; }      // (the address bar of a phone: nothing to do)
    measure(); if (was !== cine) open(true);
    s = at && secs.filter(function (s) { return s.el === at.el; })[0];
    scrollTo({ top: !s || s.el === hero.el && (cine || was) ? 0 : cine && s.scene ? s.top + s.scene.span * at.p : s.top + s.h * at.p - vh / 2, behavior: 'instant' }); kick();
  }
  addEventListener('resize', relayout); mq.addEventListener('change', relayout);
  addEventListener('load', again);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(again);

  /* ---------------------------------------------------------------- scroll magnet
     A full-screen scene that has almost taken its place is pulled in the rest of the way: only in the direction of travel and
     never more than 0.4 of a screen. Inside a scene it has nothing to do. It keeps out of the way of menu links. */
  var mag = { on: !STILL && !Q.has('nosnap'), glide: 0, timer: 0, held: false, menu: false }, ENDS = 'onscrollend' in window;
  function pull() {
    if (!mag.on || !cine || mag.held || mag.menu || mag.glide) return;
    var y = scrollY, reach = vh * 0.4, to = null;
    [say].concat(scenes).forEach(function (s) {
      if (way > 0 && s !== say && !s.over && s.top - y > 2 && s.top - y < reach) to = s.top;
      if (way < 0 && !s.next && y - s.top - s.span > 2 && y - s.top - s.span < reach) to = s.top + s.span;
    });
    if (to === null) return;
    var from = y, t0 = performance.now(), ms = 320 + Math.abs(to - from) / vh * 700;
    mag.glide = requestAnimationFrame(function step(now) {
      var x = clamp((now - t0) / ms, 0, 1);
      scrollTo({ top: from + (to - from) * (1 - Math.pow(1 - x, 3)), behavior: 'instant' });
      mag.glide = x < 1 ? requestAnimationFrame(step) : 0;
    });
  }
  function stopGlide() { cancelAnimationFrame(mag.glide); mag.glide = 0; clearTimeout(mag.timer); mag.menu = false; }     // the visitor takes over
  function rest(ms) { clearTimeout(mag.timer); mag.timer = setTimeout(function () { mag.menu = false; pull(); }, ms); }
  addEventListener('scroll', function () { if (ENDS) clearTimeout(mag.timer); else if (!mag.held) rest(160); }, { passive: true });
  if (ENDS) addEventListener('scrollend', function () { if (mag.menu) mag.menu = false; else if (!mag.glide) rest(110); });
  addEventListener('wheel', stopGlide, { passive: true });
  addEventListener('keydown', function (e) { if (/^(Arrow|Page|Home|End| $)/.test(e.key)) stopGlide(); });
  addEventListener('touchstart', function () { stopGlide(); mag.held = true; }, { passive: true });
  ['touchend', 'touchcancel'].forEach(function (t) { addEventListener(t, function () { mag.held = false; rest(200); }, { passive: true }); });
  QB.mag = mag; QB.scenes = S;                                                           // for tools/snaptest.js

  /* ---------------------------------------------------------------- menu */
  var menu = $('.menu');
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (menu.open && !(e.target.closest && e.target.closest('summary'))) menu.open = false;
    if (a) { stopGlide(); mag.menu = true; rest(1500); }                                // (nothing to scroll: the magnet is back after 1.5 s)
  });
  addEventListener('keydown', function (e) { if (e.key === 'Escape') menu.open = false; });
  if (location.hash.length > 1) addEventListener('load', function () {                 // opened at a section: the scenes above have their height only now
    var el = document.getElementById(location.hash.slice(1)); if (el && !way) { measure(); el.scrollIntoView({ behavior: 'instant' }); }
  });

  /* ---------------------------------------------------------------- the glass card catches the light under the cursor */
  var card = $('.hero-card');
  card.addEventListener('pointermove', function (e) {
    var r = card.getBoundingClientRect();
    card.style.setProperty('--cx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%'); card.style.setProperty('--cy2', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
  });

  /* ---------------------------------------------------------------- the first screen
     loading: the station's drawing on the mat blue, filling up while the picture of the desk arrives -> reveal: as soon as the picture
     is here and the frames run evenly, the blue gives way to it, soft at first, then sharp -> ui: the texts -> ready: the drawing is
     gone -> live: the 3D station has quietly taken the place of the one in the picture. The page can be scrolled all the time; nobody
     waits for the picture longer than 2.5 s. */
  var pic = $('img.stage-hero'), loader = $('.loader'), sector = $('.loader-fill'), opened = false, load = 0, goal = 0.9, t0 = 0, was = 0, calm = 0, here = false;      // here: the picture is
  function slice(k) {                                     // a sector of the station's outline (161.2 x 91.2, corners 17 mm), clockwise from the top
    for (var d = 'M0 0', i = 0, n = Math.ceil(k * 120); i <= n; i++) {
      var a = Math.min(i / 120, k) * Math.PI * 2, c = Math.abs(Math.sin(a)), s = Math.abs(Math.cos(a)), R = 17, X = 80.6 - R, Y = 45.6 - R, r = Math.min(80.6 / (c || 1e-9), 45.6 / (s || 1e-9));
      if (r * c > X && r * s > Y) { var b = X * c + Y * s; r = b + Math.sqrt(b * b - X * X - Y * Y + R * R); }      // in a corner: where the ray meets its circle
      d += 'L' + (r * Math.sin(a)).toFixed(2) + ' ' + (-r * Math.cos(a)).toFixed(2);
    }
    return d + 'Z';
  }
  function after(ms, fn) { if (STILL || !ms) fn(); else setTimeout(fn, ms); }
  function sharp() { intro.classList.add('sharp'); }
  function open(now) {                                     // now: the visitor scrolls already, or came back to the middle of the page
    if (opened) return; opened = true; goal = 1; doc.classList.remove('first');
    doc.classList.add('reveal');
    after(now ? 0 : 300, function () { doc.classList.remove('loading'); doc.classList.add('ui'); });
    after(now ? 0 : 1300, function () { doc.classList.add('ready'); if (cine && !now) warm(); });
    if (cine) after(now ? 200 : 1100, live);
  }
  function warm() {                                        // the station of the next scene slides in half transparent, and the graphics card builds a program for that (0.07-0.2 s):
    var box = document.createElement('div'), img = new Image(), n = 30; box.className = 'warm';      // a copy too faint to see does it now, while the first screen stands still
    img.className = 'big-img'; img.alt = ''; img.src = $('.big-img').src; box.appendChild(img);
    img.decode().then(function () { document.body.appendChild(box); requestAnimationFrame(function f() { if (n--) requestAnimationFrame(f); else box.remove(); }); }, function () {});
  }
  function live() {
    if (live.done || Q.has('no3d') || (navigator.connection && navigator.connection.saveData)) { spare(); return; }
    live.done = true; QB.still = STILL;
    QB.ready = function () { doc.classList.add('live'); };
    QB.fail = function () { doc.classList.remove('live'); spare(); };
    import('./scene.js').catch(function (e) { console.warn('3D station not loaded', e); spare(); });
    setTimeout(function () { if (!doc.classList.contains('live')) spare(); }, 1500);      // slow line: a picture for the second screen meanwhile
  }
  function spare() { var im = $('.stage-say'); if (im.dataset.src) { im.src = im.dataset.src; delete im.dataset.src; } }
  measure();
  if (cine && doc.classList.contains('loading')) {
    (pic.decode ? pic.decode() : Promise.resolve()).then(function () { here = true; if (opened) sharp(); }).catch(function () {});      // no picture: the soft copy from the page itself stays
    var drawn = function () { if (!t0) { t0 = performance.now(); doc.classList.remove('first'); } };       // the drawing is on the screen: now the page under it
    try { new PerformanceObserver(function (l) { if (l.getEntriesByName('first-contentful-paint').length) drawn(); }).observe({ type: 'paint', buffered: true }); } catch (e) {}
    setTimeout(drawn, 1500);                               // a browser that does not tell, a page opened in the background
    (function fill(now) {
      calm = now - was < 45 ? calm + 1 : 0; was = now;
      if (!opened && t0 && (STILL ? here : now - t0 > 2500 || here && now - t0 > 700 && calm > 3)) { open(); if (here) after(150, sharp); }
      load = STILL ? 1 : load + (goal - load) * 0.14; loader.style.setProperty('--load', load.toFixed(3)); sector.setAttribute('d', slice(load));
      if (!doc.classList.contains('ready')) requestAnimationFrame(fill);
    })(performance.now());
  } else { doc.classList.remove('first'); sharp(); open(true); }
  frame();
})();
