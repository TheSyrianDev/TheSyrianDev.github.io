/* The sun, as a model rather than a drawing.
   One sphere from three.js wears an equirectangular map of the photosphere
   (Solar System Scope, CC BY 4.0, from NASA imagery) and turns slowly. A small
   shader darkens the limb toward deep orange and keeps the chromosphere hot at
   the very edge; the glow around the disc is a CSS drop-shadow, so nothing
   pale is painted inside the canvas. Rendered only while it is on screen;
   Vendored: vendor/three.module.js (r169), assets/space/sun.webp. */
import * as THREE from "./vendor/three.module.js";

const host = document.querySelector("[data-sun]");
if (host) {
  const canvas = document.createElement("canvas");
  canvas.className = "ascii-canvas";
  canvas.setAttribute("aria-hidden", "true");
  host.append(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
  camera.position.set(0, 0, 8.8);

  const map = new THREE.TextureLoader().load("/assets/space/sun.webp", () => draw());
  map.anisotropy = 4;

  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: map } },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vPosView;
      void main() {
        vUv = uv;
        vNormalView = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vPosView = mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D map;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vPosView;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(-vPosView);
        float mu = clamp(dot(n, v), 0.0, 1.0);
        vec3 c = texture2D(map, vUv).rgb;
        // limb darkening: the centre is near white-hot, the rim drops away
        c *= 0.22 + 0.78 * pow(mu, 0.5);
        // deeper, redder toward the limb
        c = mix(c, vec3(0.98, 0.36, 0.08), pow(1.0 - mu, 3.0) * 0.5);
        // a hot chromosphere right at the edge
        c += vec3(1.0, 0.6, 0.25) * pow(1.0 - mu, 22.0) * 0.9;
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  });

  const sun = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), material);
  sun.rotation.z = 0.12;                    // a little axial tilt
  scene.add(sun);

  const draw = () => renderer.render(scene, camera);
  // a lost GL context (GPU reset, too many contexts) must be allowed to come back; three re-uploads on restore
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (raf) { cancelAnimationFrame(raf); raf = 0; } });
  canvas.addEventListener("webglcontextrestored", () => { sync(); draw(); });
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  };
  new ResizeObserver(resize).observe(host);
  resize();

  let raf = 0, prev = 0, seen = false;
  const loop = (t) => {
    raf = requestAnimationFrame(loop);
    const dt = prev ? Math.min(0.05, (t - prev) / 1000) : 0;
    prev = t;
    if (!still.matches) sun.rotation.y += dt * 0.055;
    draw();
  };
  const sync = () => {
    const go = seen && !document.hidden;
    if (go && !raf) { prev = 0; raf = requestAnimationFrame(loop); }
    if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }).observe(host);
  document.addEventListener("visibilitychange", sync);
  document.addEventListener("themechange", () => requestAnimationFrame(resize));
}
