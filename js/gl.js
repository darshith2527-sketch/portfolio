/*
 * Fixed WebGL background.
 * - Large soft teal shapes morphing over a pale field, always moving.
 * - The cursor drags a smooth, liquid wake through the shapes.
 * - Rendered at low resolution (the image is soft, so it looks the same) for smoothness.
 *   Fine grain is a separate, cheap CSS layer (.grain).
 * - Brightness follows the section in view (data-light / data-glow on each section).
 *
 * When you have a hero photo, set HERO_IMAGE to its path (e.g. "assets/hero.jpg").
 */
(function () {
  var HERO_IMAGE = null;
  var SCALE = 0.4;          // render resolution vs screen
  var TRAIL = 8;            // points in the cursor wake

  var canvas = document.getElementById('gl');
  var gl = canvas && canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) { document.documentElement.classList.add('no-gl'); return; }

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var vert = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var frag = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH','precision highp float;','#else','precision mediump float;','#endif',
    'uniform vec2 uRes;uniform float uTime;uniform float uScroll;uniform float uLight;uniform float uGlow;',
    'uniform vec3 uTrail[' + TRAIL + '];',
    'uniform sampler2D uImg;uniform float uHasImg;uniform vec2 uImgRes;',
    'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);',
    ' return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}',
    'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<3;i++){v+=a*noise(p);p=p*2.02+11.7;a*=.5;}return v;}',
    'void main(){',
    ' vec2 uv=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uRes;',
    ' float asp=uRes.x/uRes.y;',
    ' vec2 p=vec2(uv.x*asp,uv.y);',
    // liquid wake: each trail point pushes the field away, softly
    ' vec2 off=vec2(0.);',
    ' for(int i=0;i<' + TRAIL + ';i++){',
    '  vec2 d=p-vec2(uTrail[i].x*asp,uTrail[i].y);',
    '  off+=d*exp(-dot(d,d)*7.)*uTrail[i].z;',
    ' }',
    ' p-=off*.32;',
    ' float t=uTime*.11;',
    ' float sc=uScroll*.35;',
    ' vec2 q=p*.62+vec2(0.,sc*.6);',
    ' vec2 w=vec2(fbm(q+vec2(t,-t*.6)),fbm(q+vec2(5.2-t*.7,1.3+t*.4)));',
    ' vec2 w2=vec2(fbm(q+w*1.4+vec2(1.7,9.2)+t*.5),fbm(q+w*1.4+vec2(8.3,2.8)-t*.4));',
    ' float f=fbm(q+w2*1.5);',
    ' float shape=smoothstep(.25,.36,f);',               // 1 = pale, 0 = dark shape
    ' if(uHasImg>.5){',
    '  vec2 iuv=uv;float ra=asp/(uImgRes.x/uImgRes.y);',
    '  if(ra>1.){iuv.y=(iuv.y-.5)/ra+.5;}else{iuv.x=(iuv.x-.5)*ra+.5;}',
    '  iuv-=off*.5;iuv.y+=sc*.3;',
    '  shape=mix(shape,dot(texture2D(uImg,iuv).rgb,vec3(.299,.587,.114)),.8);',
    ' }',
    // keep the bottom-left (where the name sits) a touch darker for legibility
    ' shape*=mix(.3,1.,smoothstep(1.05,.5,uv.y+(1.-uv.x)*.18));',
    ' shape*=mix(.6,1.,smoothstep(.0,.16,uv.y));',
    ' vec3 dark=vec3(.0,.075,.082);vec3 darker=vec3(.0,.035,.03);vec3 pale=vec3(.72,.76,.74);',
    ' vec3 dk=mix(darker,dark,smoothstep(.18,.34,f));',
    ' vec3 col=mix(dk,pale,shape*uLight);',
    ' col+=vec3(0.,.075,.09)*uGlow*smoothstep(.3,.43,f)*(1.-uLight);',
    ' gl_FragColor=vec4(col,1.);',
    '}'
  ].join('\n');

  function sh(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; }
    return s;
  }
  var vs = sh(gl.VERTEX_SHADER, vert), fs = sh(gl.FRAGMENT_SHADER, frag);
  if (!vs || !fs) { document.documentElement.classList.add('no-gl'); return; }
  var prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { document.documentElement.classList.add('no-gl'); return; }
  gl.useProgram(prog);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  var U = {};
  ['uRes', 'uTime', 'uScroll', 'uLight', 'uGlow', 'uTrail', 'uImg', 'uHasImg', 'uImgRes']
    .forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
  gl.uniform1i(U.uImg, 0);
  gl.uniform1f(U.uHasImg, 0);

  if (HERO_IMAGE) {
    var tex = gl.createTexture();
    var img = new Image();
    img.onload = function () {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.uniform2f(U.uImgRes, img.naturalWidth, img.naturalHeight);
      gl.uniform1f(U.uHasImg, 1);
    };
    img.src = HERO_IMAGE;
  }

  /* ---------- Size ---------- */
  var vw = 0, vh = 0;
  function resize() {
    vw = window.innerWidth; vh = window.innerHeight;
    canvas.width = Math.max(2, Math.round(vw * SCALE));
    canvas.height = Math.max(2, Math.round(vh * SCALE));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    measure();
  }

  /* ---------- Section brightness (measured once, not every frame) ---------- */
  var sections = [].slice.call(document.querySelectorAll('[data-light]'));
  var bands = [];
  function measure() {
    var y = window.scrollY;
    bands = sections.map(function (s) {
      var r = s.getBoundingClientRect();
      return { top: r.top + y, bottom: r.bottom + y, light: parseFloat(s.dataset.light), glow: parseFloat(s.dataset.glow || 0) };
    });
  }
  window.addEventListener('load', measure);
  window.addEventListener('portfolio:layout', measure);

  /* ---------- Cursor wake ---------- */
  var trail = [], target = { x: .5, y: .5 }, energy = 0, lastX = null, lastY = null;
  for (var i = 0; i < TRAIL; i++) trail.push({ x: .5, y: .5 });
  var trailArr = new Float32Array(TRAIL * 3);
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    var x = e.clientX / vw, y = e.clientY / vh;
    if (lastX !== null) energy = Math.min(1, energy + Math.hypot(x - lastX, y - lastY) * 6);
    else trail.forEach(function (pt) { pt.x = x; pt.y = y; });
    lastX = x; lastY = y; target.x = x; target.y = y;
  }, { passive: true });

  window.addEventListener('resize', resize);
  resize();

  /* ---------- Loop (shares GSAP's ticker so everything moves in one frame) ---------- */
  var light = 1, glow = 0, time = 0, last = performance.now();
  function frame() {
    var now = performance.now();
    var dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!reduced) time += dt;
    var k = 1 - Math.pow(.001, dt);       // frame-rate independent easing
    trail[0].x += (target.x - trail[0].x) * Math.min(1, k * 4);
    trail[0].y += (target.y - trail[0].y) * Math.min(1, k * 4);
    for (var i = 1; i < TRAIL; i++) {
      trail[i].x += (trail[i - 1].x - trail[i].x) * Math.min(1, k * 3);
      trail[i].y += (trail[i - 1].y - trail[i].y) * Math.min(1, k * 3);
    }
    energy *= Math.pow(.25, dt);
    var str = reduced ? 0 : (.25 + energy * .75);
    for (i = 0; i < TRAIL; i++) {
      trailArr[i * 3] = trail[i].x; trailArr[i * 3 + 1] = trail[i].y;
      trailArr[i * 3 + 2] = lastX === null ? 0 : str * (1 - i / TRAIL);
    }

    var y = window.scrollY, mid = y + vh * .5, tl = light, tg = glow;
    for (i = 0; i < bands.length; i++) {
      if (mid >= bands[i].top && mid < bands[i].bottom) { tl = bands[i].light; tg = bands[i].glow; break; }
    }
    light += (tl - light) * Math.min(1, k * .9);
    glow += (tg - glow) * Math.min(1, k * .9);

    gl.uniform1f(U.uTime, time);
    gl.uniform1f(U.uScroll, y / vh);
    gl.uniform1f(U.uLight, light);
    gl.uniform1f(U.uGlow, glow);
    gl.uniform3fv(U.uTrail, trailArr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  if (window.gsap) gsap.ticker.add(frame);
  else (function raf() { frame(); requestAnimationFrame(raf); })();
})();
