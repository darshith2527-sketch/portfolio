/*
 * Fixed WebGL layer.
 * - Slow, blurred light bands with heavy film grain (the reference's hero photo look).
 * - The hero word "DARSH" is drawn here so the cursor can tear it apart.
 * - The background bends away from the cursor.
 * - Brightness follows the section in view (data-light / data-glow on each section).
 *
 * When you have a hero photo, set HERO_IMAGE to its path (e.g. "assets/hero.jpg").
 * It will be shown blurred and grainy, tinted to the same palette.
 */
(function () {
  var HERO_IMAGE = null;
  var HERO_WORD = 'DARSH';

  var canvas = document.getElementById('gl');
  var gl = canvas && (canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' }));
  if (!gl) { document.documentElement.classList.add('no-gl'); return; }

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var vert = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var frag = [
    'precision highp float;',
    'uniform vec2 uRes;uniform float uTime;uniform vec2 uMouse;uniform float uVel;uniform float uHover;',
    'uniform float uScroll;uniform float uLight;uniform float uGlow;uniform float uDpr;',
    'uniform sampler2D uText;uniform float uHasText;uniform sampler2D uImg;uniform float uHasImg;uniform vec2 uImgRes;',
    'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);',
    ' return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}',
    'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+17.1;a*=.5;}return v;}',
    'void main(){',
    ' vec2 fr=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);',
    ' vec2 p=fr/uRes.y;',
    ' vec2 m=uMouse/uRes.y;',
    ' vec2 d=p-m;float fall=exp(-dot(d,d)/(.075));',
    ' vec2 q=p-d*fall*(.18+uVel*.5)*uHover;',
    ' float t=uTime*.035;',
    ' float sc=uScroll/uRes.y;',
    ' vec2 w=vec2(fbm(q*1.05+vec2(t,sc*.15)),fbm(q*1.05-vec2(t,0.)+4.2));',
    ' float f=fbm(q*.85+w*1.7+vec2(0.,sc*.2));',
    ' float rib=sin((q.x*1.2-q.y*1.8)*2.1+w.x*3.2+t*2.5)*.5+.5;',
    ' float light=smoothstep(.38,.8,mix(f,rib,.45));',
    ' if(uHasImg>.5){',
    '  vec2 iuv=fr/uRes;float ra=(uRes.x/uRes.y)/(uImgRes.x/uImgRes.y);',
    '  if(ra>1.){iuv.y=(iuv.y-.5)/ra+.5;}else{iuv.x=(iuv.x-.5)*ra+.5;}',
    '  iuv+=(q-p)*.6+vec2(0.,sc*.3);',
    '  vec3 ic=texture2D(uImg,iuv).rgb;light=mix(light,dot(ic,vec3(.299,.587,.114)),.85);',
    ' }',
    ' vec3 deep=vec3(0.,.039,.024);vec3 teal=vec3(0.,.075,.083);vec3 pale=vec3(.75,.79,.77);',
    ' vec3 col=mix(deep,teal,smoothstep(.2,.7,f));',
    ' col=mix(col,pale,light*uLight);',
    ' col+=vec3(0.,.07,.085)*uGlow*smoothstep(.5,.85,f)*(1.-uLight);',
    ' float weave=sin(fr.x*1.9/uDpr)*sin(fr.y*1.9/uDpr)*.5+.5;',
    ' col*=1.-weave*.1*light*uLight;',
    ' if(uHasText>.5){',
    '  vec2 tp=fr;tp.y+=uScroll;',
    '  float dm=length(fr-uMouse);float ft=exp(-(dm*dm)/pow(190.*uDpr,2.))*uHover;',
    '  float sl=floor(tp.y/(11.*uDpr));',
    '  float st=floor(uTime*10.);',
    '  float jx=hash(vec2(sl,st))-.5;float jy=hash(vec2(sl*1.7,st+3.))-.5;',
    '  float amt=ft*(.35+uVel*1.6);',
    '  tp.x+=jx*110.*uDpr*amt;tp.y+=jy*18.*uDpr*amt;',
    '  float ta=texture2D(uText,tp/uRes).a;',
    '  float g=hash(fr+fract(uTime*3.1)*97.);',
    '  float thr=.5+(g-.5)*(.4+ft*1.1);',
    '  float a=step(thr,ta)*step(.02,ta);',
    '  col=mix(col,vec3(1.),a);',
    ' }',
    ' float gr=hash(fr+fract(uTime*7.)*311.);',
    ' col+=(gr-.5)*(.13+.08*light*uLight);',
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
  ['uRes', 'uTime', 'uMouse', 'uVel', 'uHover', 'uScroll', 'uLight', 'uGlow', 'uDpr', 'uText', 'uHasText', 'uImg', 'uHasImg', 'uImgRes']
    .forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });

  function makeTex(unit) {
    var t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return t;
  }
  var textTex = makeTex(0), imgTex = makeTex(1);
  gl.uniform1i(U.uText, 0); gl.uniform1i(U.uImg, 1);
  gl.uniform1f(U.uHasText, 0); gl.uniform1f(U.uHasImg, 0);

  var dpr = 1, W = 0, H = 0;
  var textCanvas = document.createElement('canvas');
  var tctx = textCanvas.getContext('2d');
  var fontReady = false;

  function drawText() {
    if (!fontReady || !W) return;
    textCanvas.width = W; textCanvas.height = H;
    tctx.clearRect(0, 0, W, H);
    var heroWord = document.querySelector('.hero-word');
    var cs = heroWord ? getComputedStyle(heroWord) : null;
    var margin = cs ? parseFloat(cs.paddingLeft) * dpr : 20 * dpr;
    var avail = W - margin * 2;
    var size = 100 * dpr;
    tctx.font = '700 ' + size + 'px "Schibsted Bold"';
    if ('letterSpacing' in tctx) tctx.letterSpacing = (-0.02 * size) + 'px';
    var mw = tctx.measureText(HERO_WORD).width;
    size = size * avail / mw;
    tctx.font = '700 ' + size + 'px "Schibsted Bold"';
    if ('letterSpacing' in tctx) tctx.letterSpacing = (-0.02 * size) + 'px';
    var mt = tctx.measureText(HERO_WORD);
    var asc = mt.actualBoundingBoxAscent || size * .72;
    var desc = mt.actualBoundingBoxDescent || 0;
    var left = mt.actualBoundingBoxLeft || 0;
    tctx.fillStyle = '#fff';
    tctx.textBaseline = 'alphabetic';
    tctx.fillText(HERO_WORD, margin + left, H / 2 + (asc - desc) / 2);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textCanvas);
    gl.uniform1f(U.uHasText, 1);
    document.documentElement.classList.add('gl-text');
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = Math.floor(window.innerWidth * dpr);
    H = Math.floor(window.innerHeight * dpr);
    canvas.width = W; canvas.height = H;
    gl.viewport(0, 0, W, H);
    gl.uniform2f(U.uRes, W, H);
    gl.uniform1f(U.uDpr, dpr);
    drawText();
  }

  // Fonts: draw the hero word once the bold face is ready
  if (document.fonts && document.fonts.load) {
    document.fonts.load('700 100px "Schibsted Bold"').then(function () { fontReady = true; drawText(); })
      .catch(function () { fontReady = true; drawText(); });
  } else { fontReady = true; }

  if (HERO_IMAGE) {
    var img = new Image();
    img.onload = function () {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, imgTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.uniform2f(U.uImgRes, img.naturalWidth, img.naturalHeight);
      gl.uniform1f(U.uHasImg, 1);
    };
    img.src = HERO_IMAGE;
  }

  // Pointer, smoothed
  var mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999, vel: 0, hover: 0, thover: 0 };
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    var nx = e.clientX * dpr, ny = e.clientY * dpr;
    if (mouse.tx < -9000) { mouse.x = nx; mouse.y = ny; }
    var dx = nx - mouse.tx, dy = ny - mouse.ty;
    mouse.vel = Math.min(1, mouse.vel + Math.sqrt(dx * dx + dy * dy) / (90 * dpr));
    mouse.tx = nx; mouse.ty = ny; mouse.thover = 1;
  }, { passive: true });
  document.addEventListener('pointerleave', function () { mouse.thover = 0; });

  // Section brightness
  var sections = [].slice.call(document.querySelectorAll('[data-light]'));
  var light = 1, glow = 0;
  function sectionTargets() {
    var mid = window.innerHeight * .5, tl = light, tg = glow;
    for (var i = 0; i < sections.length; i++) {
      var r = sections[i].getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) {
        tl = parseFloat(sections[i].dataset.light); tg = parseFloat(sections[i].dataset.glow || 0); break;
      }
    }
    return [tl, tg];
  }

  window.addEventListener('resize', resize);
  resize();

  var start = performance.now(), visible = true;
  document.addEventListener('visibilitychange', function () { visible = !document.hidden; if (visible) requestAnimationFrame(loop); });

  function loop(now) {
    if (!visible) return;
    var t = (now - start) / 1000;
    mouse.x += (mouse.tx - mouse.x) * .12;
    mouse.y += (mouse.ty - mouse.y) * .12;
    mouse.vel *= .93;
    mouse.hover += (mouse.thover - mouse.hover) * .06;
    var tg = sectionTargets();
    light += (tg[0] - light) * .045;
    glow += (tg[1] - glow) * .045;
    gl.uniform1f(U.uTime, reduced ? 0 : t);
    gl.uniform2f(U.uMouse, mouse.x, mouse.y);
    gl.uniform1f(U.uVel, mouse.vel);
    gl.uniform1f(U.uHover, reduced ? 0 : mouse.hover);
    gl.uniform1f(U.uScroll, window.scrollY * dpr);
    gl.uniform1f(U.uLight, light);
    gl.uniform1f(U.uGlow, glow);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
