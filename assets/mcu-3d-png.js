/**
 * Single-Context Three.js Marvel 3D Asset Engine
 * - Actual 3D geometry (CylinderGeometry discs) for circular objects (Cap Shield, Spider Vinyl)
 * - High-quality 2.5D multi-slice relief meshes for complex silhouettes (Mjolnir, Stormbreaker,
 *   Loki Crown, Scarlet Crown, Infinity Gauntlet, Miss Minutes, Emerald Avengers Crest)
 * - Uses exact background-removed transparent PNG textures with zero AI regeneration.
 */
(() => {
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const targets = Array.from(document.querySelectorAll('[data-mcu-3d-png]'));
    if (!targets.length || prefersReduced) return;

    function loadThree() {
        if (window.THREE) return Promise.resolve(window.THREE);
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
            script.async = true;
            script.onload = () => (window.THREE ? resolve(window.THREE) : reject(new Error('THREE missing')));
            script.onerror = () => reject(new Error('Failed to load Three.js'));
            document.head.appendChild(script);
        });
    }

    function init() {
        loadThree().then((THREE) => {
            let renderer;
            try {
                renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
                renderer.outputEncoding = THREE.sRGBEncoding;
            } catch (_) {
                return;
            }

            const canvas = renderer.domElement;
            canvas.setAttribute('aria-hidden', 'true');
            canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:35;';
            document.body.appendChild(canvas);

            const texLoader = new THREE.TextureLoader();
            const entries = [];

            targets.forEach((el, idx) => {
                const src = el.getAttribute('data-mcu-3d-png');
                const img = el.querySelector('img');
                if (!src) return;

                const scene = new THREE.Scene();
                const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
                camera.position.z = 3.2;

                const ambient = new THREE.AmbientLight(0xffffff, 1.3);
                const keyLight = new THREE.DirectionalLight(0xffffff, 0.35);
                keyLight.position.set(2.2, 3.2, 4.0);
                scene.add(ambient, keyLight);

                const group = new THREE.Group();
                scene.add(group);

                const entry = {
                    el,
                    img,
                    scene,
                    camera,
                    group,
                    visible: false,
                    hoverX: 0,
                    hoverY: 0,
                    spinBoost: 0,
                    phase: idx * 0.85,
                    ready: false
                };

                const isDisc = src.includes('spider_vinyl');

                texLoader.load(src, (texture) => {
                    texture.encoding = THREE.sRGBEncoding;
                    const aspect = (texture.image && texture.image.height)
                        ? texture.image.width / texture.image.height
                        : 1;

                    const h = aspect >= 1 ? 1.56 / aspect : 1.56;
                    const w = h * aspect;

                    if (isDisc) {
                        // Actual 3D Cylindrical Disc Geometry with metallic rim + exact PNG face
                        const radius = Math.min(w, h) * 0.49;
                        const cylGeo = new THREE.CylinderGeometry(radius, radius, 0.11, 48, 1, true);
                        cylGeo.rotateX(Math.PI / 2);
                        const rimMat = new THREE.MeshStandardMaterial({
                            color: src.includes('cap_shield') ? 0x8b1e24 : 0x18181b,
                            metalness: 0.7,
                            roughness: 0.28
                        });
                        const rim = new THREE.Mesh(cylGeo, rimMat);

                        const faceGeo = new THREE.PlaneGeometry(w, h);
                        const faceMat = new THREE.MeshBasicMaterial({
                            map: texture,
                            transparent: true,
                            alphaTest: 0.1,
                            side: THREE.DoubleSide
                        });
                        const front = new THREE.Mesh(faceGeo, faceMat);
                        front.position.z = 0.056;
                        const back = new THREE.Mesh(faceGeo, faceMat);
                        back.position.z = -0.056;

                        group.add(rim, back, front);
                    } else {
                        // High-quality 2.5D multi-slice relief preserving exact transparent PNG silhouette
                        const geo = new THREE.PlaneGeometry(w, h);
                        const matFace = new THREE.MeshBasicMaterial({
                            map: texture,
                            transparent: true,
                            alphaTest: 0.1,
                            side: THREE.DoubleSide
                        });
                        const matSlice = new THREE.MeshBasicMaterial({
                            map: texture,
                            transparent: true,
                            alphaTest: 0.15,
                            color: 0x222222,
                            opacity: 0.65,
                            side: THREE.DoubleSide
                        });

                        const slices = [-0.045, -0.025, 0, 0.025, 0.045];
                        slices.forEach((z, sIdx) => {
                            const isOuter = sIdx === 0 || sIdx === slices.length - 1;
                            const mesh = new THREE.Mesh(geo, isOuter ? matFace : matSlice);
                            mesh.position.z = z;
                            group.add(mesh);
                        });
                    }

                    entry.ready = true;
                    if (img) img.style.opacity = '0';
                });

                el.addEventListener('pointermove', (e) => {
                    const r = el.getBoundingClientRect();
                    entry.hoverY = ((e.clientX - r.left) / r.width - 0.5) * 0.85;
                    entry.hoverX = -((e.clientY - r.top) / r.height - 0.5) * 0.85;
                }, { passive: true });

                el.addEventListener('pointerleave', () => {
                    entry.hoverX = 0;
                    entry.hoverY = 0;
                }, { passive: true });

                el.addEventListener('click', () => {
                    entry.spinBoost = Math.PI * 2;
                });

                entries.push(entry);
            });

            const observer = new IntersectionObserver((items) => {
                items.forEach((item) => {
                    const found = entries.find((e) => e.el === item.target);
                    if (found) found.visible = item.isIntersecting;
                });
            }, { rootMargin: '80px' });

            entries.forEach((e) => observer.observe(e.el));

            let rafId = 0;
            let lastW = 0;
            let lastH = 0;
            const clock = new THREE.Clock();

            function renderLoop() {
                rafId = requestAnimationFrame(renderLoop);
                if (document.hidden) return;

                const dpr = Math.min(window.devicePixelRatio || 1, 2);
                const vw = window.innerWidth;
                const vh = window.innerHeight;
                if (vw !== lastW || vh !== lastH) {
                    renderer.setPixelRatio(dpr);
                    renderer.setSize(vw, vh, false);
                    lastW = vw;
                    lastH = vh;
                }

                const t = clock.getElapsedTime();
                renderer.setScissorTest(false);
                renderer.clear();
                renderer.setScissorTest(true);

                for (let i = 0; i < entries.length; i++) {
                    const e = entries[i];
                    if (!e.visible || !e.ready) continue;

                    const rect = e.el.getBoundingClientRect();
                    if (rect.width <= 0 || rect.height <= 0) continue;

                    const bottom = vh - rect.bottom;
                    renderer.setViewport(rect.left, bottom, rect.width, rect.height);
                    renderer.setScissor(rect.left, bottom, rect.width, rect.height);

                    if (e.camera.aspect !== rect.width / rect.height) {
                        e.camera.aspect = rect.width / rect.height;
                        e.camera.updateProjectionMatrix();
                    }

                    if (e.spinBoost > 0.01) {
                        e.spinBoost *= 0.88;
                    } else {
                        e.spinBoost = 0;
                    }

                    const targetY = e.hoverY + e.spinBoost;
                    const targetX = e.hoverX;
                    e.group.rotation.y += (targetY - e.group.rotation.y) * 0.14;
                    e.group.rotation.x += (targetX - e.group.rotation.x) * 0.14;

                    renderer.render(e.scene, e.camera);
                }
            }

            rafId = requestAnimationFrame(renderLoop);

            window.addEventListener('pagehide', () => {
                cancelAnimationFrame(rafId);
                observer.disconnect();
                entries.forEach((e) => {
                    e.group.traverse((obj) => {
                        if (obj.geometry) obj.geometry.dispose();
                        if (obj.material) {
                            if (obj.material.map) obj.material.map.dispose();
                            obj.material.dispose();
                        }
                    });
                });
                renderer.dispose();
                if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
            }, { once: true });
        }).catch(() => {
            // Keep exact PNG <img> fallback if CDN unavailable
        });
    }

    if ('requestIdleCallback' in window) {
        window.requestIdleCallback(init, { timeout: 900 });
    } else {
        setTimeout(init, 250);
    }
})();
