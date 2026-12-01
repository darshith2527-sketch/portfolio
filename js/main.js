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

    if (reduced) return;

    /* Intro: page fade + header */
    gsap.from('.site-header > *', { opacity: 0, y: -10, duration: 1, ease: 'expo.out', stagger: .06, delay: .2, clearProps: 'opacity,transform' });
    gsap.from('.hero-name, .hero-sub', { opacity: 0, y: 24, duration: 1.6, ease: 'power3.out', stagger: .12, delay: .15 });
    gsap.from('.hero-foot', { opacity: 0, duration: 1.2, delay: .6 });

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
      gsap.from(sk.querySelector('.skill-word'), {
        opacity: 0, y: 30, duration: 1.4, ease: 'power3.out',
        scrollTrigger: { trigger: sk, start: 'top 75%' }
      });
      gsap.from(sk.querySelectorAll('.thumb'), {
        opacity: 0, y: 12, duration: 1, ease: 'power3.out', stagger: .05,
        scrollTrigger: { trigger: sk, start: 'top 55%' }
      });
    });

    /* Stack words: rise in */
    gsap.utils.toArray('.stack-list li').forEach(function (li) {
      gsap.from(li, {
        y: 20, opacity: 0, duration: 1.2, ease: 'power3.out',
        scrollTrigger: { trigger: li, start: 'top 92%' }
      });
    });

    /* Portrait + achievements */
    gsap.from('.portrait', { clipPath: 'inset(100% 0 0 0)', duration: 1.6, ease: 'expo.inOut', scrollTrigger: { trigger: '.portrait', start: 'top 85%' } });
    gsap.utils.toArray('.ach-list li').forEach(function (li, i) {
      gsap.from(li, { opacity: 0, y: 10, duration: .8, ease: 'expo.out', delay: (i % 6) * .05, scrollTrigger: { trigger: li, start: 'top 95%' } });
    });

    /* Footer word */
    gsap.from('.foot-word', { y: 20, opacity: 0, duration: 1.4, ease: 'power3.out', scrollTrigger: { trigger: '.foot-word', start: 'top 95%' } });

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

    ScrollTrigger.addEventListener('refresh', function () { window.dispatchEvent(new Event('portfolio:layout')); });
    ScrollTrigger.refresh();
  }
})();
