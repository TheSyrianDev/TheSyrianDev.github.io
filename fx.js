/* Faint gold constellation behind the hero only.
   Few, dim, slow points. A soft glow follows the pointer. Runs only while the
   hero is on screen and the tab is visible. Without WebGL, with reduced motion
   or if three.js fails to load, the CSS dots on .stage stay as a static fallback. */
(() => {
  const stage = document.querySelector(".stage");
  const canvas = document.getElementById("fx");
  if (!stage || !canvas) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try {
    const t = document.createElement("canvas");
    if (!(t.getContext("webgl2") || t.getContext("webgl"))) return;
  } catch { return; }

  const start = async () => {
    let THREE;
    try { THREE = await import("./vendor/three.module.js"); } catch { return; }
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "low-power" }); } catch { return; }

    const COUNT = 46, LINK = 7.5, MAX_LINKS = 160;
    const gold = new THREE.Color("#e3b24f");
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.z = 30;

    const dot = (stops) => {
      const c = document.createElement("canvas"); c.width = c.height = 64;
      const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      stops.forEach(([o, a]) => r.addColorStop(o, `rgba(255,255,255,${a})`));
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    };

    const base = new Float32Array(COUNT * 3), ph = new Float32Array(COUNT * 2), pos = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      base[i * 3] = Math.random() * 2 - 1; base[i * 3 + 1] = Math.random() * 2 - 1; base[i * 3 + 2] = Math.random() * 0.6 - 0.3;
      ph[i * 2] = Math.random() * 6.28; ph[i * 2 + 1] = 0.25 + Math.random() * 0.4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    scene.add(new THREE.Points(geo, new THREE.PointsMaterial({
      size: 1.1, map: dot([[0, 1], [0.3, 0.7], [1, 0]]), color: gold, transparent: true, opacity: 0.55, depthWrite: false,
    })));

    const lp = new Float32Array(MAX_LINKS * 6);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.BufferAttribute(lp, 3));
    scene.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: gold, transparent: true, opacity: 0.1, depthWrite: false })));

    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot([[0, 0.5], [0.5, 0.12], [1, 0]]), color: gold, transparent: true, opacity: 0.16, depthWrite: false }));
    glow.scale.set(16, 16, 1);
    scene.add(glow);

    // light theme: a deeper gold so the points read on paper
    const tint = () => {
      const light = document.documentElement.dataset.theme === "light";
      scene.traverse((o) => { if (o.material) o.material.color.set(light ? "#a6720c" : "#e3b24f"); });
    };
    tint();
    document.addEventListener("themechange", tint);

    let halfW = 20, halfH = 12;
    const ptr = { tx: 0, ty: 0, x: 0, y: 0 };
    const resize = () => {
      const w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z; halfW = halfH * camera.aspect;
    };
    resize();
    new ResizeObserver(resize).observe(stage);
    stage.addEventListener("pointermove", (e) => {
      const r = stage.getBoundingClientRect();
      ptr.tx = ((e.clientX - r.left) / r.width) * 2 - 1; ptr.ty = -(((e.clientY - r.top) / r.height) * 2 - 1);
    }, { passive: true });

    const frame = (ms) => {
      const t = ms / 1000;
      ptr.x += (ptr.tx - ptr.x) * 0.05; ptr.y += (ptr.ty - ptr.y) * 0.05;
      for (let i = 0; i < COUNT; i++) {
        pos[i * 3] = (base[i * 3] + Math.sin(t * ph[i * 2 + 1] * 0.5 + ph[i * 2]) * 0.03) * halfW;
        pos[i * 3 + 1] = (base[i * 3 + 1] + Math.cos(t * ph[i * 2 + 1] * 0.4 + ph[i * 2]) * 0.03) * halfH;
        pos[i * 3 + 2] = base[i * 3 + 2] * 10;
      }
      geo.attributes.position.needsUpdate = true;
      let n = 0;
      for (let i = 0; i < COUNT && n < MAX_LINKS; i++) for (let j = i + 1; j < COUNT && n < MAX_LINKS; j++) {
        const dx = pos[i * 3] - pos[j * 3], dy = pos[i * 3 + 1] - pos[j * 3 + 1];
        if (dx * dx + dy * dy < LINK * LINK) {
          lp.set([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]], n * 6); n++;
        }
      }
      lg.setDrawRange(0, n * 2);
      lg.attributes.position.needsUpdate = true;
      glow.position.set(ptr.x * halfW, ptr.y * halfH, 0);
      camera.position.x = ptr.x * 0.8; camera.position.y = ptr.y * 0.5;
      renderer.render(scene, camera);
    };

    let raf = 0, inView = true;
    const loop = (ms) => { frame(ms); raf = requestAnimationFrame(loop); };
    const sync = () => {
      const run = inView && !document.hidden;
      if (run && !raf) raf = requestAnimationFrame(loop);
      if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    };
    new IntersectionObserver(([e]) => { inView = e.isIntersecting; sync(); }).observe(stage);
    document.addEventListener("visibilitychange", sync);
    frame(0);
    stage.classList.add("fx-on");
    sync();
  };

  /* Keep it off the critical path. */
  const go = () => ("requestIdleCallback" in window ? requestIdleCallback(start, { timeout: 2500 }) : setTimeout(start, 600));
  document.readyState === "complete" ? go() : addEventListener("load", go);
})();
