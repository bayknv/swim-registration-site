/* ==========================================================================
   hero.js — поверхность воды в первом экране.
   Обычная плоскость Three.js, волны считаются в вершинном шейдере,
   цвет и блики — во фрагментном. Если WebGL недоступен или пользователь
   просит меньше анимации, остаётся градиент из CSS.
   ========================================================================== */

(function () {
  let canvas = document.getElementById('hero-canvas');
  if (!canvas || !window.THREE) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Если WebGL2 на устройстве не завёлся — пробуем WebGL1 на новом canvas
     (после неудачной попытки старый canvas уже нельзя переиспользовать). */
  function createRenderer(el) {
    const opts = { canvas: el, antialias: true, alpha: true, powerPreference: 'high-performance' };
    try {
      return new THREE.WebGLRenderer(opts);
    } catch (e) {
      const fresh = el.cloneNode(false);
      el.replaceWith(fresh);
      try {
        return new THREE.WebGL1Renderer(Object.assign({}, opts, { canvas: fresh }));
      } catch (e2) {
        return null;
      }
    }
  }

  let renderer = createRenderer(canvas);
  if (!renderer) {
    if (canvas.isConnected) canvas.remove();
    return;
  }
  canvas = renderer.domElement;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 200);
  camera.position.set(0, 1.9, 7.2);

  const lookAt = new THREE.Vector3(0, 0.95, -10);

  const uniforms = {
    uTime:  { value: 0 },
    uCam:   { value: new THREE.Vector3() },
    uDeep:  { value: new THREE.Color('#03101C') },
    uShallow: { value: new THREE.Color('#08303E') },
    uSky:   { value: new THREE.Color('#155A66') },
    uSun:   { value: new THREE.Color('#D6FFF7') }
  };

  const geometry = new THREE.PlaneGeometry(110, 80, 190, 150);
  geometry.rotateX(-Math.PI / 2);

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vHeight;

      /* четыре синусоиды разной длины — вместе дают «живую» воду */
      float wave(vec2 p, float t) {
        float h = 0.0;
        h += 0.20 * sin(p.x * 0.95 + t * 0.80);
        h += 0.13 * sin(p.y * 1.25 - t * 1.10);
        h += 0.07 * sin((p.x + p.y * 1.7) * 2.10 + t * 1.65);
        h += 0.035 * sin((p.x * 1.8 - p.y) * 3.40 - t * 2.20);
        return h;
      }

      void main() {
        vec3 pos = position;
        float h = wave(pos.xz, uTime);
        pos.y += h;

        /* нормаль из разности высот — дёшево и достаточно для блика */
        float e = 0.4;
        float hx = wave(pos.xz + vec2(e, 0.0), uTime);
        float hz = wave(pos.xz + vec2(0.0, e), uTime);
        vNormalW = normalize(vec3(-(hx - h) / e, 1.0, -(hz - h) / e));

        vHeight = h;
        vec4 world = modelMatrix * vec4(pos, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uSky;
      uniform vec3 uSun;
      uniform vec3 uCam;
      uniform float uTime;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vHeight;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(uCam - vWorld);

        /* Френель: у горизонта вода зеркалит небо, под ногами — тёмная */
        float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);

        float nearMix = clamp((vWorld.z + 30.0) / 40.0, 0.0, 1.0);
        vec3 water = mix(uDeep, uShallow, nearMix * 0.9);

        vec3 R = reflect(-V, N);
        vec3 sky = mix(uSky * 0.45, uSky * 1.25, clamp(R.y * 2.2, 0.0, 1.0));
        vec3 col = mix(water, sky, fres * 0.9);

        /* свет: широкий блик + узкая солнечная дорожка */
        vec3 L = normalize(vec3(0.42, 0.55, -0.72));
        float ndl = max(dot(N, L), 0.0);
        col += uSky * pow(ndl, 2.2) * 0.45;

        float sheen = pow(max(dot(R, L), 0.0), 18.0);
        col += vec3(0.72, 0.95, 0.95) * sheen * 0.20;

        float spec = pow(max(dot(R, L), 0.0), 620.0);
        col += vec3(0.86, 1.0, 0.99) * spec * 2.0;

        /* свет на гребнях волн */
        float crest = smoothstep(0.12, 0.45, vHeight);
        col += vec3(0.55, 0.92, 0.90) * crest * 0.09;

        /* медленная каустика — ощущение глубины */
        float caustic = sin(vWorld.x * 2.6 + uTime * 0.7) * sin(vWorld.z * 2.1 - uTime * 0.55);
        col += uShallow * smoothstep(0.55, 1.0, caustic) * 0.06;

        /* растворяем воду в фоне страницы, чтобы не было видно края плоскости */
        float d = length(vWorld.xz - uCam.xz);
        float fog = smoothstep(14.0, 38.0, d);
        col = mix(col, uSky * 0.55, fog * 0.85);

        /* дымка у горизонта — светлая полоса, за которой вода растворяется */
        float haze = smoothstep(30.0, 44.0, d);
        col = mix(col, uSun * 0.35, haze * 0.55);
        float alpha = 1.0 - smoothstep(34.0, 47.0, d);

        gl_FragColor = vec4(col, alpha);
      }
    `
  });

  const water = new THREE.Mesh(geometry, material);
  water.position.set(0, 0, -6);
  scene.add(water);

  /* --- размеры ---------------------------------------------------------- */
  function resize() {
    const w = canvas.clientWidth || canvas.parentElement.clientWidth;
    const h = canvas.clientHeight || canvas.parentElement.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  /* --- реакция на мышь и скролл ----------------------------------------- */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const hero = canvas.closest('.hero') || canvas.parentElement;

  window.addEventListener('pointermove', e => {
    pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
    pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

  let scrollProgress = 0;
  function onScroll() {
    const rect = hero.getBoundingClientRect();
    const total = rect.height || 1;
    scrollProgress = Math.min(1, Math.max(0, -rect.top / total));
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* --- кадр ------------------------------------------------------------- */
  const clock = new THREE.Clock();
  let visible = true;

  function frame() {
    const t = clock.getElapsedTime();
    uniforms.uTime.value = t;

    pointer.x += (pointer.tx - pointer.x) * 0.045;
    pointer.y += (pointer.ty - pointer.y) * 0.045;

    const targetY = 1.5 + scrollProgress * 1.5;
    const targetZ = 6.4 - scrollProgress * 1.6;
    camera.position.x += (pointer.x * 0.55 - camera.position.x) * 0.05;
    camera.position.y += (targetY - pointer.y * 0.12 - camera.position.y) * 0.06;
    camera.position.z += (targetZ - camera.position.z) * 0.06;
    lookAt.x = pointer.x * 0.35;
    camera.lookAt(lookAt);

    uniforms.uCam.value.copy(camera.position);
    renderer.render(scene, camera);
  }

  function loop() {
    if (!visible) return;
    frame();
    requestAnimationFrame(loop);
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      const wasVisible = visible;
      visible = entries[0].isIntersecting;
      if (visible && !wasVisible) loop();
    }, { threshold: 0 }).observe(hero);
  }

  if (reduceMotion) {
    camera.lookAt(lookAt);
    uniforms.uCam.value.copy(camera.position);
    uniforms.uTime.value = 12;
    renderer.render(scene, camera);
    window.addEventListener('resize', () => { resize(); renderer.render(scene, camera); });
  } else {
    loop();
  }
})();
