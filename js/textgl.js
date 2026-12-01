/*
 * WebGL type layer (like the reference): big words are rasterised to textures and
 * drawn on the GPU, exactly over their (now transparent) DOM text, which stays for
 * selection, screen readers and search engines.
 *
 * Shader effects:
 *  - Cursor: grain chunks are eaten out of the letters and smeared along the mouse's
 *    direction, with flickering grainy edges; it heals as the cursor leaves.
 *  - Reveal: words dissolve in / out of grain (driven from main.js via TextGL.control).
 *  - Edges: a fine static grain on letter edges at all times.
 */
(function () {
  var SELECTOR = '.hero-name, .skill-word, .stack-list li, .foot-word';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var canvas = document.createElement('canvas');
  canvas.id = 'gltext';
  canvas.setAttribute('aria-hidden', 'true');
  var gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return;

  var vert = [
    'attribute vec2 p;uniform vec4 uRect;uniform vec2 uView;varying vec2 vUv;varying vec2 vPx;',
    'void main(){vUv=p;vPx=uRect.xy+p*uRect.zw;vec2 c=vPx/uView*2.-1.;gl_Position=vec4(c.x,-c.y,0.,1.);}'
  ].join('\n');
  var frag = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif',
    'uniform sampler2D uTex;uniform vec4 uRect;uniform vec2 uMouse;uniform vec2 uVel;',
    'uniform float uHover;uniform float uReveal;uniform float uTime;uniform float uFs;',
    'varying vec2 vUv;varying vec2 vPx;',
    'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);',
    ' return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}',
    'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<3;i++){v+=a*noise(p);p=p*2.03+17.1;a*=.5;}return v/.875;}',
    'void main(){',
    ' vec2 lp=vPx-uRect.xy;',
    ' float R=uFs*.85+30.;',
    ' float d=length(vPx-uMouse);',
    ' float fall=smoothstep(R,R*.12,d)*uHover;',
    ' vec2 uv=vUv;',
    ' float g;',
    ' if(fall>.001){',
    // chunky displacement, drifting, plus a smear along the cursor's motion
    '  vec2 dn=vec2(fbm(lp/(uFs*.28)+vec2(3.1,0.)+uTime*.7),fbm(lp/(uFs*.28)+vec2(0.,7.7)-uTime*.7))-.5;',
    '  uv-=((dn*uFs*.32+uVel*uFs*.24)*fall)/uRect.zw;',
    '  g=hash(floor(lp)+floor(uTime*30.)*vec2(1.7,9.3));',
    ' } else {',
    '  g=hash(floor(lp));',
    ' }',
    ' float a=texture2D(uTex,uv).a;',
    ' if(a<.01){gl_FragColor=vec4(0.);return;}',
    // grain edges: fine at rest, flickering and rougher under the cursor
    ' float edge=.5+(g-.5)*(.3+fall*.9);',
    ' a=smoothstep(edge-.03,edge+.03,a);',
    ' if(fall>.001){',
    '  float n=fbm(lp/(uFs*.2)+uTime*.9);',
    '  a*=step(fall*.62,n*.8+g*.28);',
    ' }',
    ' if(uReveal<.999){',
    '  float rn=fbm(lp/(uFs*.33)+11.)*.75+hash(floor(lp*.5))*.25;',
    '  a*=step(rn,uReveal*1.25-.12);',
    ' }',
    ' gl_FragColor=vec4(a,a,a,a);',
    '}'
  ].join('\n');

  function sh(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; }
    return s;
  }
  var vs = sh(gl.VERTEX_SHADER, vert), fs = sh(gl.FRAGMENT_SHADER, frag);
  if (!vs || !fs) return;
  var prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform1i(gl.getUniformLocation(prog, 'uTex'), 0);

  var U = {};
  ['uRect', 'uView', 'uMouse', 'uVel', 'uHover', 'uReveal', 'uTime', 'uFs'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });

  document.body.appendChild(canvas);
  document.documentElement.classList.add('has-gltext');

  /* ---------- Items ---------- */
  var items = [];
  var byEl = new Map();
  [].slice.call(document.querySelectorAll(SELECTOR)).forEach(function (el) {
    var it = { el: el, tex: gl.createTexture(), ready: false, reveal: 1, hover: 0, pad: 0, fs: 16, w: 0, h: 0 };
    gl.bindTexture(gl.TEXTURE_2D, it.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    el.classList.add('gltext');
    items.push(it); byEl.set(el, it);
  });

  var dpr = 1, vw = 0, vh = 0;
  var raster = document.createElement('canvas');
  var rctx = raster.getContext('2d');

  function rasterise(it) {
    var el = it.el, cs = getComputedStyle(el);
    if (cs.display === 'none') { it.ready = false; return; }
    var r = el.getBoundingClientRect();
    var fsz = parseFloat(cs.fontSize);
    var lh = cs.lineHeight === 'normal' ? fsz * 1.2 : parseFloat(cs.lineHeight);
    var pad = Math.round(fsz * .5);
    var scale = Math.min(dpr, 2);
    var w = Math.ceil((r.width + pad * 2) * scale), h = Math.ceil((r.height + pad * 2) * scale);
    var max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (w > max || h > max) { scale *= Math.min(max / w, max / h); w = Math.ceil((r.width + pad * 2) * scale); h = Math.ceil((r.height + pad * 2) * scale); }
    raster.width = w; raster.height = h;
    rctx.setTransform(scale, 0, 0, scale, 0, 0);
    rctx.clearRect(0, 0, w, h);
    var font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + fsz + 'px ' + cs.fontFamily;
    rctx.font = font;
    if ('letterSpacing' in rctx) rctx.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
    rctx.fillStyle = '#fff';
    rctx.textBaseline = 'alphabetic';
    var m = rctx.measureText('Hg');
    var asc = m.fontBoundingBoxAscent || fsz * .8, desc = m.fontBoundingBoxDescent || fsz * .2;
    var text = el.innerText || el.textContent;
    if (cs.textTransform === 'uppercase') text = text.toUpperCase();
    var lines = text.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    var x0 = pad + parseFloat(cs.paddingLeft), y0 = pad + parseFloat(cs.paddingTop);
    lines.forEach(function (line, i) {
      var lw = rctx.measureText(line).width;
      var cw = r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      var x = cs.textAlign === 'center' ? x0 + (cw - lw) / 2 : (cs.textAlign === 'right' || cs.textAlign === 'end') ? x0 + cw - lw : x0;
      rctx.fillText(line, x, y0 + i * lh + (lh - (asc + desc)) / 2 + asc);
    });
    gl.bindTexture(gl.TEXTURE_2D, it.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, raster);
    it.pad = pad; it.fs = fsz; it.w = r.width; it.h = r.height; it.ready = true;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    vw = window.innerWidth; vh = window.innerHeight;
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uView, vw, vh);
  }
  function rebuild() { items.forEach(rasterise); }

  resize();
  var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  fontsReady.then(rebuild);
  var rt;
  window.addEventListener('resize', function () { resize(); clearTimeout(rt); rt = setTimeout(rebuild, 150); });

  /* ---------- Pointer ---------- */
  var fine = window.matchMedia('(pointer: fine)').matches;
  var mouse = { x: -1e4, y: -1e4, vx: 0, vy: 0, px: null, py: null };
  if (fine) window.addEventListener('pointermove', function (e) {
    if (mouse.px !== null) {
      mouse.vx += (e.clientX - mouse.px) * .04; mouse.vy += (e.clientY - mouse.py) * .04;
    }
    mouse.px = e.clientX; mouse.py = e.clientY; mouse.x = e.clientX; mouse.y = e.clientY;
  }, { passive: true });
  document.addEventListener('pointerleave', function () { mouse.x = mouse.y = -1e4; });

  /* ---------- Loop ---------- */
  var time = 0, last = performance.now();
  function frame() {
    var now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now; time += dt;
    var k = 1 - Math.pow(.002, dt);
    mouse.vx *= Math.pow(.02, dt); mouse.vy *= Math.pow(.02, dt);
    var vl = Math.hypot(mouse.vx, mouse.vy), vmax = 1;
    var vx = vl > vmax ? mouse.vx / vl * vmax : mouse.vx, vy = vl > vmax ? mouse.vy / vl * vmax : mouse.vy;

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(U.uTime, time);
    gl.uniform2f(U.uMouse, mouse.x, mouse.y);
    gl.uniform2f(U.uVel, vx, vy);

    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it.ready || it.reveal <= 0) continue;
      var r = it.el.getBoundingClientRect();
      if (r.bottom < -it.pad || r.top > vh + it.pad || r.width === 0) continue;
      var R = it.fs * .85 + 30;
      var near = mouse.x > r.left - R && mouse.x < r.right + R && mouse.y > r.top - R && mouse.y < r.bottom + R;
      it.hover += ((near ? 1 : 0) - it.hover) * Math.min(1, k * (near ? 1.6 : .9));
      gl.bindTexture(gl.TEXTURE_2D, it.tex);
      // scale quad if layout width changed since rasterising (e.g. mid-resize)
      var sx = it.w ? r.width / it.w : 1, sy = it.h ? r.height / it.h : 1;
      gl.uniform4f(U.uRect, r.left - it.pad * sx, r.top - it.pad * sy, (it.w + it.pad * 2) * sx, (it.h + it.pad * 2) * sy);
      gl.uniform1f(U.uHover, fine ? it.hover : 0);
      gl.uniform1f(U.uReveal, it.reveal);
      gl.uniform1f(U.uFs, it.fs);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }
  if (window.gsap) gsap.ticker.add(frame);
  else (function raf() { frame(); requestAnimationFrame(raf); })();

  /* ---------- API for main.js reveals ---------- */
  window.TextGL = {
    has: function (el) { return byEl.has(el); },
    control: function (el) {
      var it = byEl.get(el), tw = null;
      it.reveal = 0;
      return {
        to: function (target, dur, delay) {
          if (tw) tw.kill();
          tw = gsap.to(it, { reveal: target, duration: dur || 1.1, delay: delay || 0, ease: target ? 'power2.out' : 'power2.in' });
          return tw;
        },
        set: function (p) { if (tw) tw.kill(); it.reveal = p; }
      };
    },
    refresh: rebuild
  };
})();
