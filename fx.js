/* Gold constellation behind the hero.
   The stars sit on a sphere around the camera. Moving the pointer turns the
   view toward it, and stars near the pointer drift away from it and brighten.
   Stars are small sparkles, each spinning at its own speed, and every star
   leaves a fading trail behind it as it moves across the screen.
   Leave the pointer still for a few seconds and the view starts turning on its
   own from wherever it is, like a slow panorama, drifting up to the top, then
   down to the bottom, and back; move it again and the turn eases off there.
   The monogram tilts toward the pointer and sways with the panorama.
   Runs only while the hero is on screen and the tab is visible. Without WebGL,
   with reduced motion or if three.js fails to load, the CSS dots on .stage stay
   as a static fallback. */
(() => {
  const stage = document.querySelector(".stage");
  const canvas = document.getElementById("fx");
  if (!stage || !canvas) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  // Shared pointer state, in -1..1 across the stage (y up), plus when it last moved.
  const ptr = { tx: 0, ty: 0, x: 0, y: 0, seen: false, last: -1e9 };
  const IDLE_AFTER = 2500;   // ms without movement before the panorama starts
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const r = stage.getBoundingClientRect();
    ptr.tx = Math.max(-1.2, Math.min(1.2, ((e.clientX - r.left) / r.width) * 2 - 1));
    ptr.ty = Math.max(-1.2, Math.min(1.2, -(((e.clientY - r.top) / r.height) * 2 - 1)));
    ptr.seen = true; ptr.last = performance.now();
  }, { passive: true });
  const idle = (now) => now - ptr.last > IDLE_AFTER;

  // The monogram: a 3D tilt toward the pointer, a slow sway while idle.
  const art = document.querySelector(".mark-art");
  const tilt = { x: 0, y: 0 };
  const tiltFrame = (now, dt, spin) => {
    if (!art) return;
    let ax, ay;
    if (idle(now) || !ptr.seen) { ax = Math.sin(spin * 1.3) * 0.35; ay = Math.sin(now / 2600) * 0.25; }
    else { ax = ptr.x; ay = ptr.y; }
    const k = 1 - Math.exp(-dt * 5);
    tilt.x += (ax - tilt.x) * k; tilt.y += (ay - tilt.y) * k;
    art.style.transform = `perspective(900px) rotateY(${(tilt.x * 16).toFixed(2)}deg) rotateX(${(tilt.y * 12).toFixed(2)}deg) translate3d(${(tilt.x * 6).toFixed(1)}px, ${(-tilt.y * 5).toFixed(1)}px, 0)`;
  };

  const start = async () => {
    try {
      const t = document.createElement("canvas");
      if (!(t.getContext("webgl2") || t.getContext("webgl"))) return;
    } catch { return; }
    let THREE;
    try { THREE = await import("./vendor/three.module.js"); } catch { return; }
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" }); } catch { return; }

    const COUNT = 440, LINK = 7.5, MAX_LINKS = 760;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 200);

    const dot = (stops) => {
      const c = document.createElement("canvas"); c.width = c.height = 64;
      const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      stops.forEach(([o, a]) => r.addColorStop(o, `rgba(255,255,255,${a})`));
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    };

    // Stars on a thick shell around the camera, so turning always shows more sky.
    const base = [], twinkle = new Float32Array(COUNT * 2);
    for (let i = 0; i < COUNT; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const rad = 22 + Math.random() * 26;
      base.push(new THREE.Vector3(s * Math.cos(a) * rad, u * rad * 0.7, s * Math.sin(a) * rad));
      twinkle[i * 2] = Math.random() * 6.28; twinkle[i * 2 + 1] = 0.6 + Math.random() * 1.6;
    }
    // Links between near neighbours, found once.
    const pairs = [];
    for (let i = 0; i < COUNT && pairs.length < MAX_LINKS; i++)
      for (let j = i + 1; j < COUNT && pairs.length < MAX_LINKS; j++)
        if (base[i].distanceTo(base[j]) < LINK) pairs.push(i, j);

    const pos = new Float32Array(COUNT * 3), col = new Float32Array(COUNT * 3);
    const spinA = new Float32Array(COUNT * 2), sizeA = new Float32Array(COUNT), shapeA = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      spinA[i * 2] = Math.random() * 6.28;
      spinA[i * 2 + 1] = (Math.random() < 0.5 ? -1 : 1) * (0.15 + Math.random() ** 2 * 2.6);   // rad/s, most slow, a few fast
      sizeA[i] = 1.7 + Math.random() ** 3 * 2.6;
      shapeA[i] = Math.random() < 0.7 ? 0 : 1;   // four-point sparkle or five-point star
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.setAttribute("aCol", geo.attributes.color);
    geo.setAttribute("aSpin", new THREE.BufferAttribute(spinA, 2));
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizeA, 1));
    geo.setAttribute("aShape", new THREE.BufferAttribute(shapeA, 1));

    // Two star shapes side by side in one texture.
    const starTex = (() => {
      const c = document.createElement("canvas"); c.width = 256; c.height = 128;
      const g = c.getContext("2d");
      const star = (cx, n, inner) => {
        g.save(); g.translate(cx, 64);
        const glow = g.createRadialGradient(0, 0, 0, 0, 0, 60);
        glow.addColorStop(0, "rgba(255,255,255,.55)"); glow.addColorStop(0.25, "rgba(255,255,255,.12)"); glow.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = glow; g.fillRect(-64, -64, 128, 128);
        g.beginPath();
        for (let k = 0; k < n * 2; k++) {
          const r = k % 2 ? inner : 58, a = (k / (n * 2)) * Math.PI * 2 - Math.PI / 2;
          g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.closePath(); g.fillStyle = "#fff"; g.fill();
        g.restore();
      };
      star(64, 4, 11); star(192, 5, 24);
      const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
      return t;
    })();
    const pointsMat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: starTex }, uTime: { value: 0 }, uScale: { value: 400 }, uOpacity: { value: 1 }, uSizeK: { value: 1 },
        uGold: { value: new THREE.Color("#e3b24f") }, uCore: { value: new THREE.Color("#fff1cf") } },
      transparent: true, depthWrite: false,
      vertexShader: `
        attribute vec3 aCol; attribute vec2 aSpin; attribute float aSize; attribute float aShape;
        uniform float uTime, uScale, uSizeK;
        varying vec3 vCol; varying float vAng, vShape;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uSizeK * uScale / -mv.z;
          vCol = aCol; vAng = aSpin.x + aSpin.y * uTime; vShape = aShape;
        }`,
      fragmentShader: `
        uniform sampler2D uMap; uniform float uOpacity; uniform vec3 uGold, uCore;
        varying vec3 vCol; varying float vAng, vShape;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float c = cos(vAng), s = sin(vAng);
          p = mat2(c, -s, s, c) * p;
          if (dot(p, p) > 0.25) discard;
          vec2 uv = vec2((p.x + 0.5 + vShape) * 0.5, 0.5 - p.y);
          // brightness rides in the colour; turn it into alpha and a paler core
          float b = vCol.r / max(uGold.r, 0.001);
          float t = texture2D(uMap, uv).a;
          vec3 col = mix(uGold, uCore, clamp(b - 0.45, 0.0, 1.0) * 0.8 * smoothstep(0.4, 1.0, t));
          gl_FragColor = vec4(col, t * clamp(b, 0.3, 1.0) * uOpacity);
        }`,
    });
    scene.add(new THREE.Points(geo, pointsMat));
    // a wide soft halo on every star, same positions and colours
    const haloMat = new THREE.PointsMaterial({
      size: 5, map: dot([[0, 0.4], [0.22, 0.12], [1, 0]]), vertexColors: true, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    scene.add(new THREE.Points(geo, haloMat));

    const lp = new Float32Array(pairs.length * 3);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.BufferAttribute(lp, 3));
    const lineMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.16, depthWrite: false });
    scene.add(new THREE.LineSegments(lg, lineMat));

    // Trails: every star leaves a fading line behind it across the screen.
    // Its last few screen positions are kept and drawn back through the
    // current view, so the line shows exactly the path it took.
    const SEG = 18, STEP = 16;   // samples kept, ms between samples (about 0.3 s of trail)
    const hist = new Float32Array(COUNT * SEG * 3);
    let head = 0, filled = false, lastSample = 0;
    const tp = new Float32Array(COUNT * SEG * 6), tc = new Float32Array(COUNT * SEG * 8);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute("position", new THREE.BufferAttribute(tp, 3));
    tg.setAttribute("color", new THREE.BufferAttribute(tc, 4));
    const trailMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const trails = new THREE.LineSegments(tg, trailMat);
    trails.frustumCulled = false;
    scene.add(trails);
    // and a comet tail of soft dots on the same samples, shrinking and fading
    const gp = new Float32Array(COUNT * SEG * 3), ga = new Float32Array(COUNT * SEG), gs = new Float32Array(COUNT * SEG);
    const gg = new THREE.BufferGeometry();
    gg.setAttribute("position", new THREE.BufferAttribute(gp, 3));
    gg.setAttribute("aA", new THREE.BufferAttribute(ga, 1));
    gg.setAttribute("aS", new THREE.BufferAttribute(gs, 1));
    const ghostMat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 }, uGold: { value: new THREE.Color("#e3b24f") }, uK: { value: 1 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aA, aS; uniform float uScale; varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aA > 0.003 ? aS * uScale / -mv.z : 0.0;
          vA = aA;
        }`,
      fragmentShader: `
        uniform vec3 uGold; uniform float uK; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(uGold, vA * uK * smoothstep(1.0, 0.0, d));
        }`,
    });
    const ghosts = new THREE.Points(gg, ghostMat);
    ghosts.frustumCulled = false;
    scene.add(ghosts);
    const ndc = new Float32Array((SEG + 1) * 3), wp = new Float32Array((SEG + 1) * 3);

    const glowMat = new THREE.SpriteMaterial({ map: dot([[0, 0.55], [0.45, 0.14], [1, 0]]), transparent: true, opacity: 0, depthWrite: false });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(14, 14, 1);
    scene.add(glow);

    let gold = new THREE.Color("#e3b24f");
    const tint = () => {
      const light = document.documentElement.dataset.theme === "light";
      gold = new THREE.Color(light ? "#a6720c" : "#e3b24f");
      lineMat.color.copy(gold); glowMat.color.copy(gold);
      pointsMat.uniforms.uGold.value.copy(gold);
      pointsMat.uniforms.uCore.value.set(light ? "#6b4706" : "#fff1cf");
      pointsMat.uniforms.uOpacity.value = light ? 0.55 : 1;
      pointsMat.uniforms.uSizeK.value = light ? 0.75 : 1;
      haloMat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
      haloMat.opacity = light ? 0.18 : 0.3;
      haloMat.needsUpdate = true;
      trailMat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
      trailMat.needsUpdate = true;
      ghostMat.uniforms.uGold.value.copy(gold);
      ghostMat.uniforms.uK.value = light ? 0.45 : 1.3;
      ghostMat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
      ghostMat.needsUpdate = true;
      lineMat.opacity = light ? 0.16 : 0.22;
    };
    tint();
    document.addEventListener("themechange", tint);

    let aspect = 1;
    const resize = () => {
      const w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      pointsMat.uniforms.uScale.value = ghostMat.uniforms.uScale.value = renderer.getDrawingBufferSize(new THREE.Vector2()).y / 2;
      aspect = w / h;
      camera.aspect = aspect; camera.updateProjectionMatrix();
    };
    resize();
    new ResizeObserver(resize).observe(stage);

    // View: yaw and pitch from the pointer, plus the panorama's own turn.
    // View. yaw/pitch carry the panorama and never snap back; off* is the
    // pointer's pull, measured from where the pointer was when it woke the view.
    const PMAX = 0.45;       // how far up or down the panorama tilts
    const RAMP_UP = 5;       // seconds from rest to top speed once the pointer stops
    const RAMP_DOWN = 1.2;   // seconds to come to rest once it moves
    const TOP_YAW = 0.42;    // rad/s sideways at top speed (a full turn ~15 s)
    const TOP_PHASE = 0.45;  // rad/s through the up-and-down wave at top speed (one wave ~14 s)
    const FOV = 62, WARP = 8;    // the lens widens a little at speed
    const smooth = (x) => x * x * (3 - 2 * x);   // ease in and out
    const view = { yaw: 0, pitch: 0, offYaw: 0, offPitch: 0, ramp: 0, phase: 0, wasStill: true, ax: 0, ay: 0 };
    const push = new Float32Array(COUNT * 2);   // each star's eased drift away from the pointer, in screen units
    const v = new THREE.Vector3(), euler = new THREE.Euler(0, 0, 0, "YXZ");
    let prev = 0;

    const frame = (now) => {
      const dt = Math.min(0.05, (now - (prev || now)) / 1000); prev = now;
      const k = 1 - Math.exp(-dt * 4);
      ptr.x += (ptr.tx - ptr.x) * k; ptr.y += (ptr.ty - ptr.y) * k;

      const still = idle(now) || !ptr.seen;
      if (still && !view.wasStill) {
        // resting: keep the view exactly where the pointer left it, and pick
        // up the wave at that height, heading the way it was heading
        view.yaw += view.offYaw; view.pitch += view.offPitch; view.offYaw = view.offPitch = 0;
        view.pitch = Math.max(-PMAX * 0.98, Math.min(PMAX * 0.98, view.pitch));
        const a = Math.asin(view.pitch / PMAX);
        view.phase = Math.cos(view.phase) >= 0 ? a : Math.PI - a;
      }
      if (!still && view.wasStill) { view.ax = ptr.x; view.ay = ptr.y; }
      view.wasStill = still;

      // the panorama speeds up slowly to a top speed, and slows when the pointer moves.
      // Height follows a sine wave; the sideways turn breathes with its cosine.
      view.ramp = Math.max(0, Math.min(1, view.ramp + (still ? dt / RAMP_UP : -dt / RAMP_DOWN)));
      const sp = smooth(view.ramp);
      if (sp > 0) {
        view.phase += sp * TOP_PHASE * dt;
        view.yaw += sp * TOP_YAW * (1 + 0.35 * Math.cos(view.phase)) * dt;
        view.pitch = PMAX * Math.sin(view.phase);
      }

      // the pointer pulls the view from there
      const pull = 1 - Math.exp(-dt * 2.2);
      view.offYaw += ((still ? 0 : -(ptr.x - view.ax) * 0.45) - view.offYaw) * pull;
      view.offPitch += ((still ? 0 : (ptr.y - view.ay) * 0.25) - view.offPitch) * pull;
      const pitch = Math.max(-PMAX - 0.15, Math.min(PMAX + 0.15, view.pitch + view.offPitch));
      euler.set(pitch, view.yaw + view.offYaw, 0);
      camera.quaternion.setFromEuler(euler);
      const fov = FOV + WARP * sp;
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();

      const sample = !filled || now - lastSample >= STEP;
      if (sample) { head = (head + 1) % SEG; lastSample = now; }
      pointsMat.uniforms.uTime.value = now / 1000;

      const t = now / 1000, reach = 0.32, active = !still;
      for (let i = 0; i < COUNT; i++) {
        v.copy(base[i]).project(camera);
        let tx = 0, ty = 0, lit = 0;
        if (v.z < 1 && active) {
          const dx = (v.x - ptr.x) * aspect, dy = v.y - ptr.y, d = Math.hypot(dx, dy);
          if (d < reach) {
            const f = (1 - d / reach) ** 2;
            tx = (dx / (d || 1)) * f * 0.09 / aspect; ty = (dy / (d || 1)) * f * 0.09;
            lit = f;
          }
        }
        push[i * 2] += (tx - push[i * 2]) * (1 - Math.exp(-dt * 6));
        push[i * 2 + 1] += (ty - push[i * 2 + 1]) * (1 - Math.exp(-dt * 6));
        const front = v.z < 1;
        if (front) {
          v.x += push[i * 2]; v.y += push[i * 2 + 1];
          v.unproject(camera);
        } else v.copy(base[i]);
        pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
        const b = 0.55 + 0.3 * Math.sin(t * twinkle[i * 2 + 1] + twinkle[i * 2]) + lit * 0.9;
        col[i * 3] = gold.r * b; col[i * 3 + 1] = gold.g * b; col[i * 3 + 2] = gold.b * b;

        // trail: now, then the kept samples newest to oldest
        const h = i * SEG * 3;
        if (front) v.project(camera); else v.set(9, 9, 2);
        if (sample) {
          if (!filled) for (let k = 0; k < SEG; k++) hist.set([v.x, v.y, v.z], h + k * 3);
          else hist.set([v.x, v.y, v.z], h + head * 3);
        }
        ndc[0] = v.x; ndc[1] = v.y; ndc[2] = v.z;
        for (let k = 1; k <= SEG; k++) {
          const q = h + ((head - k + 1 + SEG) % SEG) * 3;
          ndc[k * 3] = hist[q]; ndc[k * 3 + 1] = hist[q + 1]; ndc[k * 3 + 2] = hist[q + 2];
        }
        for (let k = 0; k <= SEG; k++) {
          if (ndc[k * 3 + 2] >= 1) continue;
          v.set(ndc[k * 3], ndc[k * 3 + 1], ndc[k * 3 + 2]).unproject(camera);
          wp[k * 3] = v.x; wp[k * 3 + 1] = v.y; wp[k * 3 + 2] = v.z;
        }
        for (let k = 0; k < SEG; k++) {
          const a = k * 3, bq = a + 3, o = (i * SEG + k) * 6, c = (i * SEG + k) * 8;
          const ok = ndc[a + 2] < 1 && ndc[bq + 2] < 1 && Math.abs(ndc[a] - ndc[bq]) < 0.5 && Math.abs(ndc[a + 1] - ndc[bq + 1]) < 0.5;
          tp[o] = wp[a]; tp[o + 1] = wp[a + 1]; tp[o + 2] = wp[a + 2];
          tp[o + 3] = wp[bq]; tp[o + 4] = wp[bq + 1]; tp[o + 5] = wp[bq + 2];
          const a0 = ok ? 0.55 * Math.min(1.4, b) * (1 - k / SEG) : 0, a1 = ok ? 0.55 * Math.min(1.4, b) * (1 - (k + 1) / SEG) : 0;
          tc[c] = gold.r; tc[c + 1] = gold.g; tc[c + 2] = gold.b; tc[c + 3] = a0;
          tc[c + 4] = gold.r; tc[c + 5] = gold.g; tc[c + 6] = gold.b; tc[c + 7] = a1;
          // dot at the older end of this piece; hidden when the star has not moved
          const g = i * SEG + k, moved = Math.hypot(ndc[a] - ndc[bq], ndc[a + 1] - ndc[bq + 1]) > 0.0015;
          gp[g * 3] = wp[bq]; gp[g * 3 + 1] = wp[bq + 1]; gp[g * 3 + 2] = wp[bq + 2];
          const u = 1 - (k + 1) / (SEG + 1);
          ga[g] = ok && moved ? 0.4 * u * Math.min(1.2, b) : 0;
          gs[g] = sizeA[i] * (0.18 + 0.32 * u);
        }
      }
      if (sample) filled = true;
      tg.attributes.position.needsUpdate = true;
      tg.attributes.color.needsUpdate = true;
      gg.attributes.position.needsUpdate = true;
      gg.attributes.aA.needsUpdate = true;
      gg.attributes.aS.needsUpdate = true;
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      for (let p = 0; p < pairs.length; p++) {
        const i = pairs[p];
        lp[p * 3] = pos[i * 3]; lp[p * 3 + 1] = pos[i * 3 + 1]; lp[p * 3 + 2] = pos[i * 3 + 2];
      }
      lg.attributes.position.needsUpdate = true;

      // the glow sits under the pointer and fades out while the panorama turns
      v.set(ptr.x, ptr.y, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(24);
      glow.position.copy(v);
      glowMat.opacity += ((still ? 0 : 0.22) - glowMat.opacity) * k;

      tiltFrame(now, dt, view.yaw);
      renderer.render(scene, camera);
    };

    let raf = 0, inView = true;
    const loop = (ms) => { frame(ms); raf = requestAnimationFrame(loop); };
    const sync = () => {
      const run = inView && !document.hidden;
      if (run && !raf) { prev = 0; raf = requestAnimationFrame(loop); }
      if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    };
    new IntersectionObserver(([e]) => { inView = e.isIntersecting; sync(); }).observe(stage);
    document.addEventListener("visibilitychange", sync);
    frame(performance.now());
    stage.classList.add("fx-on");
    sync();
  };

  /* Keep it off the critical path. */
  const go = () => ("requestIdleCallback" in window ? requestIdleCallback(start, { timeout: 2500 }) : setTimeout(start, 600));
  document.readyState === "complete" ? go() : addEventListener("load", go);
})();
