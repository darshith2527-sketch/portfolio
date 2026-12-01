/*
 * Interactions: smooth scroll, line/char reveals, cursor-following glitch slices,
 * thumbnail previews, showreel pill, achievements list.
 */
(function () {
  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(pointer: fine)').matches;
  var hasGsap = !!window.gsap;

  // Grainy text filters: desktop only (they are expensive on phones)
  if (!reduced && window.innerWidth >= 1024) root.setAttribute('data-text-filters', 'on');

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

  /* ---------- Fit text to width ---------- */
  function fit() {
    document.querySelectorAll('[data-fit]').forEach(function (el) {
      var cs = getComputedStyle(el);
      var avail = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      el.style.fontSize = '100px';
      var target = el.querySelector('.g-base') || el;
      var range = document.createRange();
      range.selectNodeContents(target);
      var w = range.getBoundingClientRect().width;
      if (w > 0) el.style.fontSize = (100 * avail / w) + 'px';
    });
  }

  /* ---------- Rolling links ---------- */
  document.querySelectorAll('[data-roll]').forEach(function (a) {
    var txt = a.textContent.trim();
    a.innerHTML = '<span class="roll-in" data-text="' + esc(txt) + '">' + esc(txt) + '</span>';
  });

  /* ---------- Glitch slices ---------- */
  var glitches = [].slice.call(document.querySelectorAll('.glitch'));
  glitches.forEach(function (g) {
    var html = g.innerHTML;
    g.innerHTML = '<span class="g-base">' + html + '</span><span class="g-slice" aria-hidden="true">' + html + '</span>';
  });

  /* ---------- Split chars for skill words ---------- */
  document.querySelectorAll('[data-chars] .g-base').forEach(function (base) {
    var out = '';
    base.childNodes.forEach(function (n) {
      if (n.nodeType === 3) {
        n.textContent.trim().split('').forEach(function (c) {
          out += c === ' ' ? ' ' : '<span class="char">' + esc(c) + '</span>';
        });
      } else if (n.nodeName === 'BR') out += '<br>';
    });
    base.innerHTML = out;
  });

  if (finePointer && !reduced) {
    glitches.forEach(function (g) {
      var state = { w: 0, tw: 0, raf: 0 };
      function tick() {
        state.w += (state.tw - state.w) * .18;
        g.style.setProperty('--gw', state.w.toFixed(2) + 'px');
        if (state.tw === 0 && state.w < .5) { g.classList.remove('is-cut'); state.raf = 0; return; }
        state.raf = requestAnimationFrame(tick);
      }
      g.addEventListener('pointermove', function (e) {
        var r = g.getBoundingClientRect();
        var fs = parseFloat(getComputedStyle(g).fontSize);
        g.style.setProperty('--gx', (e.clientX - r.left).toFixed(1) + 'px');
        g.style.setProperty('--gy', ((Math.random() - .5) * fs * .12).toFixed(1) + 'px');
        state.tw = fs * (.05 + Math.random() * .06);
        g.classList.add('is-cut');
        if (!state.raf) state.raf = requestAnimationFrame(tick);
      });
      g.addEventListener('pointerleave', function () {
        state.tw = 0;
        if (!state.raf) state.raf = requestAnimationFrame(tick);
      });
    });
  }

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
    fit();
    var splits = [].slice.call(document.querySelectorAll('[data-split]'));
    splits.forEach(splitLines);

    var resizeT;
    window.addEventListener('resize', function () {
      clearTimeout(resizeT);
      resizeT = setTimeout(function () {
        fit();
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

    /* Skill words: char rise + slow parallax */
    gsap.utils.toArray('.skill').forEach(function (sk) {
      var chars = sk.querySelectorAll('.char');
      gsap.from(chars, {
        yPercent: 100, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: .025,
        scrollTrigger: { trigger: sk, start: 'top 75%' }
      });
      gsap.fromTo(sk.querySelector('.skill-word'), { y: '-6vh' }, {
        y: '10vh', ease: 'none',
        scrollTrigger: { trigger: sk, start: 'top bottom', end: 'bottom top', scrub: true }
      });
      gsap.from(sk.querySelectorAll('.thumb'), {
        opacity: 0, y: 20, duration: .9, ease: 'expo.out', stagger: .05,
        scrollTrigger: { trigger: sk, start: 'top 55%' }
      });
    });

    /* Stack words: rise in */
    gsap.utils.toArray('.stack-list li').forEach(function (li) {
      gsap.from(li, {
        yPercent: 40, opacity: 0, duration: 1.2, ease: 'expo.out',
        scrollTrigger: { trigger: li, start: 'top 92%' }
      });
    });

    /* Portrait + achievements */
    gsap.from('.portrait', { clipPath: 'inset(100% 0 0 0)', duration: 1.6, ease: 'expo.inOut', scrollTrigger: { trigger: '.portrait', start: 'top 85%' } });
    gsap.utils.toArray('.ach-list li').forEach(function (li, i) {
      gsap.from(li, { opacity: 0, y: 10, duration: .8, ease: 'expo.out', delay: (i % 6) * .05, scrollTrigger: { trigger: li, start: 'top 95%' } });
    });

    /* Footer word */
    gsap.from('.foot-word', { yPercent: 30, opacity: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '.foot-word', start: 'top 95%' } });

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

    ScrollTrigger.refresh();
  }
})();
