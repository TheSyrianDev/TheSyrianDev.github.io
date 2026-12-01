/* Gold constellation behind the hero.
   The stars sit on a sphere around the camera. Moving the pointer turns the
   view toward it, and stars near the pointer drift away from it and brighten.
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
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const pointsMat = new THREE.PointsMaterial({
      size: 1.5, map: dot([[0, 1], [0.3, 0.7], [1, 0]]), vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false,
    });
    scene.add(new THREE.Points(geo, pointsMat));
    // a wide soft halo on every star, same positions and colours
    const haloMat = new THREE.PointsMaterial({
      size: 5.5, map: dot([[0, 0.55], [0.22, 0.2], [1, 0]]), vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    scene.add(new THREE.Points(geo, haloMat));

    const lp = new Float32Array(pairs.length * 3);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.BufferAttribute(lp, 3));
    const lineMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.16, depthWrite: false });
    scene.add(new THREE.LineSegments(lg, lineMat));

    const glowMat = new THREE.SpriteMaterial({ map: dot([[0, 0.55], [0.45, 0.14], [1, 0]]), transparent: true, opacity: 0, depthWrite: false });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(14, 14, 1);
    scene.add(glow);

    let gold = new THREE.Color("#e3b24f");
    const tint = () => {
      const light = document.documentElement.dataset.theme === "light";
      gold = new THREE.Color(light ? "#a6720c" : "#e3b24f");
      lineMat.color.copy(gold); glowMat.color.copy(gold);
      pointsMat.opacity = light ? 0.9 : 1;
      haloMat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
      haloMat.opacity = light ? 0.28 : 0.55;
      haloMat.needsUpdate = true;
      lineMat.opacity = light ? 0.16 : 0.22;
    };
    tint();
    document.addEventListener("themechange", tint);

    let aspect = 1;
    const resize = () => {
      const w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      aspect = w / h;
      camera.aspect = aspect; camera.updateProjectionMatrix();
    };
    resize();
    new ResizeObserver(resize).observe(stage);

    // View: yaw and pitch from the pointer, plus the panorama's own turn.
    // View. yaw/pitch carry the panorama and never snap back; off* is the
    // pointer's pull, measured from where the pointer was when it woke the view.
    const PMAX = 0.45;       // how far up or down the panorama tilts
    const RAMP_UP = 7;       // seconds from rest to top speed once the pointer stops
    const RAMP_DOWN = 1.2;   // seconds to come to rest once it moves
    const TOP_YAW = 0.09;    // rad/s sideways at top speed
    const TOP_PHASE = 0.16;  // rad/s through the up-and-down wave at top speed (one wave ~40 s)
    const smooth = (x) => x * x * (3 - 2 * x);   // ease in and out
    const view = { yaw: 0, pitch: 0, offYaw: 0, offPitch: 0, ramp: 0, phase: 0, wasStill: true, ax: 0, ay: 0 };
    const push = new Float32Array(COUNT * 2);   // each star's eased drift away from the pointer, in screen units
    const v = new THREE.Vector3(), euler = new THREE.Euler(0, 0, 0, "YXZ"), m = new THREE.Matrix4();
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
      camera.updateMatrixWorld();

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
        if (v.z < 1) {
          v.x += push[i * 2]; v.y += push[i * 2 + 1];
          v.unproject(camera);
        } else v.copy(base[i]);
        pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
        const b = 0.55 + 0.3 * Math.sin(t * twinkle[i * 2 + 1] + twinkle[i * 2]) + lit * 0.9;
        col[i * 3] = gold.r * b; col[i * 3 + 1] = gold.g * b; col[i * 3 + 2] = gold.b * b;
      }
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
