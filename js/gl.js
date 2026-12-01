/*
 * Fixed WebGL background: slow, soft light bands with a fine film grain.
 * A faint glow follows the cursor. No distortion.
 * Brightness follows the section in view (data-light / data-glow on each section).
 *
 * When you have a hero photo, set HERO_IMAGE to its path (e.g. "assets/hero.jpg").
 * It will be shown softly, tinted to the same palette.
 */
(function () {
  var HERO_IMAGE = null;

  var canvas = document.getElementById('gl');
  var gl = canvas && canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) { document.documentElement.classList.add('no-gl'); return; }

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var vert = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var frag = [
    'precision highp float;',
    'uniform vec2 uRes;uniform float uTime;uniform vec2 uMouse;uniform float uHover;',
    'uniform float uScroll;uniform float uLight;uniform float uGlow;',
    'uniform sampler2D uImg;uniform float uHasImg;uniform vec2 uImgRes;',
    'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);',
    ' return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}',
    'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+17.1;a*=.5;}return v;}',
    'void main(){',
    ' vec2 fr=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);',
    ' vec2 p=fr/uRes.y;',
    ' float t=uTime*.018;',
    ' float sc=uScroll/uRes.y;',
    ' vec2 w=vec2(fbm(p*.8+vec2(t,sc*.08)),fbm(p*.8-vec2(t,0.)+4.2));',
    ' float f=fbm(p*.6+w*1.3+vec2(0.,sc*.1));',
    ' float light=smoothstep(.32,.72,f);',
    ' if(uHasImg>.5){',
    '  vec2 iuv=fr/uRes;float ra=(uRes.x/uRes.y)/(uImgRes.x/uImgRes.y);',
    '  if(ra>1.){iuv.y=(iuv.y-.5)/ra+.5;}else{iuv.x=(iuv.x-.5)*ra+.5;}',
    '  iuv.y+=sc*.2;',
    '  vec3 ic=texture2D(uImg,iuv).rgb;light=mix(light,dot(ic,vec3(.299,.587,.114)),.85);',
    ' }',
    ' vec3 deep=vec3(0.,.035,.024);vec3 teal=vec3(0.,.07,.078);vec3 pale=vec3(.62,.67,.65);',
    ' vec3 col=mix(deep,teal,smoothstep(.2,.7,f));',
    ' col=mix(col,pale,light*uLight*.8);',
    ' col+=vec3(0.,.06,.07)*uGlow*smoothstep(.5,.85,f)*(1.-uLight);',
    ' vec2 m=uMouse/uRes.y;float dm=length(p-m);',
    ' col+=vec3(.05,.075,.075)*exp(-dm*dm/.06)*uHover;',
    ' float gr=hash(fr+fract(uTime*5.)*311.);',
    ' col+=(gr-.5)*.05;',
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
  ['uRes', 'uTime', 'uMouse', 'uHover', 'uScroll', 'uLight', 'uGlow', 'uImg', 'uHasImg', 'uImgRes']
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

  var dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
  }
  window.addEventListener('resize', resize);
  resize();

  var mouse = { x: 0, y: 0, tx: 0, ty: 0, hover: 0, thover: 0, init: false };
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    mouse.tx = e.clientX * dpr; mouse.ty = e.clientY * dpr; mouse.thover = 1;
    if (!mouse.init) { mouse.x = mouse.tx; mouse.y = mouse.ty; mouse.init = true; }
  }, { passive: true });
  document.addEventListener('pointerleave', function () { mouse.thover = 0; });

  var sections = [].slice.call(document.querySelectorAll('[data-light]'));
  var light = 1, glow = 0;
  function sectionTargets() {
    var mid = window.innerHeight * .5;
    for (var i = 0; i < sections.length; i++) {
      var r = sections[i].getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) return [parseFloat(sections[i].dataset.light), parseFloat(sections[i].dataset.glow || 0)];
    }
    return [light, glow];
  }

  var start = performance.now(), visible = true;
  document.addEventListener('visibilitychange', function () { visible = !document.hidden; if (visible) requestAnimationFrame(loop); });

  function loop(now) {
    if (!visible) return;
    mouse.x += (mouse.tx - mouse.x) * .06;
    mouse.y += (mouse.ty - mouse.y) * .06;
    mouse.hover += (mouse.thover - mouse.hover) * .04;
    var tg = sectionTargets();
    light += (tg[0] - light) * .04;
    glow += (tg[1] - glow) * .04;
    gl.uniform1f(U.uTime, reduced ? 0 : (now - start) / 1000);
    gl.uniform2f(U.uMouse, mouse.x, mouse.y);
    gl.uniform1f(U.uHover, reduced ? 0 : mouse.hover);
    gl.uniform1f(U.uScroll, window.scrollY * dpr);
    gl.uniform1f(U.uLight, light);
    gl.uniform1f(U.uGlow, glow);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
