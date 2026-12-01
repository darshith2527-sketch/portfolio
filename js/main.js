/*
 * Interactions: smooth scroll, gentle reveals, thumbnail previews,
 * showreel pill, achievements list.
 */
(function () {
  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(pointer: fine)').matches;
  var hasGsap = !!window.gsap;

  /* ---------- Film grain tile (generated once, animated by CSS) ---------- */
  (function () {
    var g = document.querySelector('.grain');
    if (!g) return;
    var c = document.createElement('canvas'); c.width = c.height = 180;
    var x = c.getContext('2d'), d = x.createImageData(180, 180);
    for (var i = 0; i < d.data.length; i += 4) {
      var v = Math.random() * 255 | 0;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
    }
    x.putImageData(d, 0, 0);
    g.style.backgroundImage = 'url(' + c.toDataURL('image/png') + ')';
  })();

  var yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- Achievements ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function renderList(id, rows) {
    var el = document.getElementById(id);
    if (!el || !rows) return;
    el.innerHTML = rows.map(function (r) {
      return '<li' + (r.placeholder ? ' class="is-ph"' : '') + '><span class="t">' + esc(r.title) +
        '</span><span class="d">' + esc(r.detail) + '</span><span class="y">' + esc(r.year) + '</span></li>';
    }).join('');
  }
  renderList('ach-list', window.ACHIEVEMENTS);
  renderList('now-list', window.NOW);

  /* ---------- Rolling links ---------- */
  document.querySelectorAll('[data-roll]').forEach(function (a) {
    var txt = a.textContent.trim();
    a.innerHTML = '<span class="roll-in" data-text="' + esc(txt) + '">' + esc(txt) + '</span>';
  });

  /* ---------- Line splitting ---------- */
  function splitLines(el) {
    if (!el.dataset.src) el.dataset.src = el.innerHTML;
    var tmp = document.createElement('div');
    tmp.innerHTML = el.dataset.src;
    var words = [];
    tmp.childNodes.forEach(function (n) {
      if (n.nodeType === 3) n.textContent.split(/\s+/).forEach(function (w) { if (w) words.push(esc(w)); });
      else if (n.nodeName === 'BR') words.push('<br>');
      else words.push(n.outerHTML);
    });
    el.innerHTML = words.map(function (w) { return w === '<br>' ? '<br>' : '<span class="w">' + w + '</span>'; }).join(' ');
    var lines = [], top = null;
    el.querySelectorAll('.w').forEach(function (w) {
      var t = w.offsetTop;
      if (top === null || Math.abs(t - top) > 2) { lines.push([]); top = t; }
      lines[lines.length - 1].push(w.innerHTML);
    });
    el.innerHTML = lines.map(function (l) {
      return '<span class="line-mask"><span class="line">' + l.join(' ') + '</span></span>';
    }).join('');
  }

  /* ---------- Thumb preview ---------- */
  var preview = document.querySelector('.preview');
  if (preview && finePointer) {
    var pMedia = preview.querySelector('.preview-media');
    var pTitle = preview.querySelector('.preview-title');
    var pDesc = preview.querySelector('.preview-desc');
    document.querySelectorAll('.thumb').forEach(function (th) {
      th.addEventListener('pointerenter', function () {
        var img = th.querySelector('img, video');
        pMedia.innerHTML = img ? img.outerHTML : '<span class="preview-ph">Add image</span>';
        pTitle.textContent = th.dataset.title || '';
        pDesc.textContent = th.dataset.desc || '';
        var r = th.getBoundingClientRect();
        var pw = preview.offsetWidth, ph = preview.offsetHeight || pw * .9;
        var x = Math.min(window.innerWidth - pw - 20, Math.max(20, r.left + r.width / 2 - pw / 2));
        var y = r.top - ph - 24;
        if (y < 70) y = r.bottom + 24;
        preview.style.transform = 'translate(' + x + 'px,' + y + 'px)';
        th.classList.add('is-active');
        preview.classList.add('is-on');
      });
      th.addEventListener('pointerleave', function () {
        th.classList.remove('is-active');
        preview.classList.remove('is-on');
      });
      th.addEventListener('click', function () { if (th.dataset.href) window.open(th.dataset.href, '_blank', 'noopener'); });
    });
    window.addEventListener('scroll', function () { preview.classList.remove('is-on'); }, { passive: true });
  }

  /* ---------- Header state ---------- */
  var header = document.querySelector('.site-header');
  function onScroll() { header.classList.toggle('is-scrolled', window.scrollY > window.innerHeight * .4); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Grain dissolve (like the reference's big-type reveals) ----------
   * Each element gets its own SVG filter: fractal noise thresholded by `progress`.
   * The filter is only attached while animating, so it costs nothing at rest. */
  var svgNS = 'http://www.w3.org/2000/svg', dzSvg = null, dzCount = 0;
  function dissolver(el) {
    if (window.TextGL && TextGL.has(el)) return TextGL.control(el);
    if (!dzSvg) {
      dzSvg = document.createElementNS(svgNS, 'svg');
      dzSvg.setAttribute('aria-hidden', 'true');
      dzSvg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      document.body.appendChild(dzSvg);
    }
    var id = 'dz' + (++dzCount);
    var f = document.createElementNS(svgNS, 'filter');
    f.setAttribute('id', id);
    f.setAttribute('x', '-5%'); f.setAttribute('y', '-10%');
    f.setAttribute('width', '110%'); f.setAttribute('height', '120%');
    f.innerHTML =
      '<feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="4" seed="' + (dzCount * 7) + '" result="n"/>' +
      '<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0 0" result="m"/>' +
      '<feComposite in="SourceGraphic" in2="m" operator="in"/>';
    dzSvg.appendChild(f);
    var cm = f.querySelector('feColorMatrix');
    var state = { p: el.dataset.dzStart === '1' ? 1 : 0, tween: null };
    function apply(p) {
      if (p >= 1) { el.style.filter = ''; el.style.visibility = ''; return; }
      if (p <= 0) { el.style.filter = ''; el.style.visibility = 'hidden'; return; }
      // noise alpha sits roughly in .25–.75; sweep the threshold across it
      var t = .78 - p * .6, A = 16;
      cm.setAttribute('values', '0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 ' + A + ' ' + (-A * t).toFixed(3));
      el.style.visibility = '';
      el.style.filter = 'url(#' + id + ')';
    }
    apply(state.p);
    return {
      to: function (target, dur, delay) {
        if (state.tween) state.tween.kill();
        state.tween = gsap.to(state, { p: target, duration: dur || 1.1, delay: delay || 0, ease: target ? 'power2.out' : 'power2.in', onUpdate: function () { apply(state.p); } });
        return state.tween;
      },
      set: function (p) { if (state.tween) state.tween.kill(); state.p = p; apply(p); }
    };
  }

  /* ---------- Hover disruption (the reference's "eaten by grain" type) ----------
   * Around the cursor the type is masked by a clumpy grain texture, so it breaks
   * into specks and chunks; away from the cursor it stays solid. CSS mask only. */
  function noiseTile(size) {
    var c = document.createElement('canvas'); c.width = c.height = size;
    var x = c.getContext('2d'), d = x.createImageData(size, size);
    var g = 12, grid = [];
    for (var i = 0; i < (g + 1) * (g + 1); i++) grid.push(Math.random());
    function lerp(a, b, t) { return a + (b - a) * t; }
    function vnoise(px, py) {
      var fx = px / size * g, fy = py / size * g, ix = Math.floor(fx), iy = Math.floor(fy);
      var tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      var w = g + 1, i0 = (ix % g) + (iy % g) * w, i1 = ((ix + 1) % g) + (iy % g) * w,
          i2 = (ix % g) + ((iy + 1) % g) * w, i3 = ((ix + 1) % g) + ((iy + 1) % g) * w;
      return lerp(lerp(grid[i0], grid[i1], tx), lerp(grid[i2], grid[i3], tx), ty);
    }
    for (var y = 0; y < size; y++) for (var xx = 0; xx < size; xx++) {
      var v = vnoise(xx, y) * .75 + Math.random() * .4;
      var k = (y * size + xx) * 4;
      d.data[k] = d.data[k + 1] = d.data[k + 2] = 0;
      d.data[k + 3] = v > .62 ? 255 : 0;
    }
    x.putImageData(d, 0, 0);
    return c.toDataURL('image/png');
  }
  if (finePointer && !reduced && hasGsap) {
    root.style.setProperty('--noise', 'url(' + noiseTile(192) + ')');
    document.querySelectorAll('.hero-name, .skill-word, .stack-list li, .foot-word').forEach(function (el) {
      if (el.classList.contains('gltext')) return;
      el.classList.add('disrupt');
      var st = { r: 0 }, tw = null, tile = 192;
      function setR() { el.style.setProperty('--r', st.r.toFixed(1) + 'px'); }
      el.addEventListener('pointerenter', function () {
        el.classList.add('is-hover');
        if (tw) tw.kill();
        var fs = parseFloat(getComputedStyle(el).fontSize);
        tw = gsap.to(st, { r: Math.max(70, fs * .9), duration: .5, ease: 'power2.out', onUpdate: setR });
      });
      el.addEventListener('pointermove', function (e) {
        var b = el.getBoundingClientRect();
        el.style.setProperty('--mx', (e.clientX - b.left).toFixed(1) + 'px');
        el.style.setProperty('--my', (e.clientY - b.top).toFixed(1) + 'px');
        el.style.setProperty('--nx', (Math.random() * tile | 0) + 'px');
        el.style.setProperty('--ny', (Math.random() * tile | 0) + 'px');
      });
      el.addEventListener('pointerleave', function () {
        if (tw) tw.kill();
        tw = gsap.to(st, { r: 0, duration: .7, ease: 'power2.inOut', onUpdate: setR,
          onComplete: function () { el.classList.remove('is-hover'); } });
      });
    });
  }

  /* ---------- Boot once fonts are ready ---------- */
  var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  fontsReady.then(boot);

  function boot() {
    var splits = [].slice.call(document.querySelectorAll('[data-split]'));
    splits.forEach(splitLines);

    var resizeT;
    window.addEventListener('resize', function () {
      clearTimeout(resizeT);
      resizeT = setTimeout(function () {
        splits.forEach(splitLines);
        if (hasGsap) { gsap.set('.line', { yPercent: 0 }); ScrollTrigger.refresh(); }
      }, 200);
    });

    if (!hasGsap) return;
    gsap.registerPlugin(ScrollTrigger);

    /* Smooth scroll */
    var lenis = null;
    if (window.Lenis && !reduced) {
      lenis = new Lenis({ lerp: .1, smoothWheel: true });
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
      gsap.ticker.lagSmoothing(0);
    }
    document.querySelectorAll('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('href');
        var target = id === '#' ? null : document.querySelector(id);
        if (!target) return;
        e.preventDefault();
        if (lenis) lenis.scrollTo(target, { duration: 1.6 });
        else target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
      });
    });

    var loader = document.querySelector('.loader');
    if (reduced) { if (loader) loader.remove(); root.classList.add('is-loaded'); return; }

    /* Intro: counter → background fades in → name dissolves in from grain */
    var heroName = dissolver(document.querySelector('.hero-name'));
    gsap.set('.site-header > *, .hero-sub, .hero-foot', { opacity: 0 });
    if (lenis) lenis.stop();
    var count = { v: 0 }, countEl = loader && loader.querySelector('.loader-count');
    var intro = gsap.timeline({ onComplete: function () { if (lenis) lenis.start(); } });
    intro
      .to(count, { v: 100, duration: 1.3, ease: 'power2.inOut', onUpdate: function () { if (countEl) countEl.textContent = String(Math.round(count.v)).padStart(3, '0'); } })
      .to(loader, { opacity: 0, duration: .6, ease: 'power2.out', onComplete: function () { if (loader) loader.remove(); root.classList.add('is-loaded'); } })
      .fromTo('#gl', { opacity: 0 }, { opacity: 1, duration: 1.4, ease: 'power2.out' }, '<')
      .add(function () { heroName.to(1, 1.4); }, '-=.7')
      .to('.site-header > *', { opacity: 1, duration: 1, ease: 'power2.out', stagger: .06, clearProps: 'opacity' }, '<.5')
      .to('.hero-sub, .hero-foot', { opacity: 1, duration: 1, ease: 'power2.out', stagger: .1 }, '<.1');

    /* (SCROLL) letter wave */
    gsap.to('.scroll-cue span', {
      opacity: .25, duration: .5, ease: 'sine.inOut', stagger: { each: .08, repeat: -1, yoyo: true }
    });

    /* Line reveals */
    splits.forEach(function (el) {
      gsap.from(el.querySelectorAll('.line'), {
        yPercent: 110, duration: 1.3, ease: 'expo.out', stagger: .07,
        scrollTrigger: { trigger: el, start: 'top 88%' }
      });
    });

    /* Section heads + labels */
    gsap.utils.toArray('.sec-head, .reel-label, .focus > .t-body, .ach > p, .meta, .foot-links, .foot-base').forEach(function (el) {
      gsap.from(el, { opacity: 0, y: 12, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top bottom-=20' } });
    });

    /* Skill panels: gentle fade up */
    gsap.utils.toArray('.skill').forEach(function (sk) {
      var word = dissolver(sk.querySelector('.skill-word'));
      ScrollTrigger.create({
        trigger: sk, start: 'top 70%', end: 'bottom 30%',
        onEnter: function () { word.to(1, 1.1); },
        onEnterBack: function () { word.to(1, 1.1); },
        onLeave: function () { word.to(0, .7); },
        onLeaveBack: function () { word.to(0, .7); }
      });
      gsap.from(sk.querySelectorAll('.thumb'), {
        opacity: 0, y: 12, duration: 1, ease: 'power3.out', stagger: .05,
        scrollTrigger: { trigger: sk, start: 'top 55%' }
      });
    });

    /* Stack words: rise in */
    gsap.utils.toArray('.stack-list li').forEach(function (li) {
      var d = dissolver(li);
      gsap.set(li, { y: 40 });
      ScrollTrigger.create({
        trigger: li, start: 'top 92%', once: true,
        onEnter: function () { d.to(1, 1.1); gsap.to(li, { y: 0, duration: 1.2, ease: 'power3.out' }); }
      });
    });

    /* Portrait + achievements */
    gsap.from('.portrait', { clipPath: 'inset(100% 0 0 0)', duration: 1.6, ease: 'expo.inOut', scrollTrigger: { trigger: '.portrait', start: 'top 85%' } });
    gsap.utils.toArray('.ach-list li').forEach(function (li, i) {
      gsap.from(li, { opacity: 0, y: 10, duration: .8, ease: 'expo.out', delay: (i % 6) * .05, scrollTrigger: { trigger: li, start: 'top 95%' } });
    });

    /* Footer word */
    var footWord = dissolver(document.querySelector('.foot-word'));
    ScrollTrigger.create({
      trigger: '.foot-word', start: 'top 95%',
      onEnter: function () { footWord.to(1, 1.3); },
      onLeaveBack: function () { footWord.to(0, .6); }
    });

    /* Showreel pill follows the cursor */
    var reel = document.getElementById('reel');
    var pill = reel && reel.querySelector('.reel-pill');
    if (reel && pill) {
      var cx = function () { return reel.clientWidth / 2; }, cy = function () { return reel.clientHeight / 2; };
      gsap.set(pill, { x: cx(), y: cy(), xPercent: -50, yPercent: -50 });
      window.addEventListener('resize', function () { gsap.set(pill, { x: cx(), y: cy() }); });
      var qx = gsap.quickTo(pill, 'x', { duration: .6, ease: 'expo.out' });
      var qy = gsap.quickTo(pill, 'y', { duration: .6, ease: 'expo.out' });
      if (finePointer) {
        reel.addEventListener('pointermove', function (e) {
          var r = reel.getBoundingClientRect(); qx(e.clientX - r.left); qy(e.clientY - r.top);
        });
        reel.addEventListener('pointerleave', function () { qx(cx()); qy(cy()); });
      }
    }

    ScrollTrigger.addEventListener('refresh', function () { window.dispatchEvent(new Event('portfolio:layout')); if (window.TextGL) TextGL.refresh(); });
    ScrollTrigger.refresh();
  }
})();
