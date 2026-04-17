// ============================================
// THE STADIUM PULSE — 3D Stadium Engine
// ============================================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/* ---------- colour palettes per zone ---------- */
const ZONE_COLORS = {
    A: { base: 0x0d2847, emissive: 0x0a4080 },
    B: { base: 0x1a0d3d, emissive: 0x3a1a7a },
    C: { base: 0x3d0d2a, emissive: 0x7a1a50 },
    D: { base: 0x3d2a0d, emissive: 0x7a5a1a },
};
const GATE_ANGLES = [0, Math.PI / 2, Math.PI, Math.PI * 1.5]; // N, E, S, W
const GATE_LABELS = ['GATE A', 'GATE B', 'GATE C', 'GATE D'];
const SECTIONS = 16;
const TIERS = [
    { innerA: 52, innerB: 37, outerA: 66, outerB: 48, baseY: 1, topY: 10, rows: 10 },
    { innerA: 68, innerB: 50, outerA: 80, outerB: 60, baseY: 11, topY: 20, rows: 8 },
    { innerA: 82, innerB: 62, outerA: 94, outerB: 72, baseY: 21, topY: 30, rows: 6 },
];

function zoneOf(section) {
    if (section < 4) return 'A';
    if (section < 8) return 'B';
    if (section < 12) return 'C';
    return 'D';
}

export class Stadium3D {
    constructor(canvas) {
        /* renderer */
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.1;
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        /* scene */
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x050510);
        this.scene.fog = new THREE.FogExp2(0x050510, 0.004);

        /* camera */
        this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 500);
        this.camera.position.set(0, 90, 130);

        /* controls */
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.06;
        this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
        this.controls.minDistance = 30;
        this.controls.maxDistance = 220;
        this.controls.target.set(0, 5, 0);
        this.controls.autoRotate = true;
        this.controls.autoRotateSpeed = 0.4;

        /* state */
        this.seatMap = new Map();          // ticketKey -> { pos: Vector3, section, row, seatNum }
        this.sectionMeshes = [];           // for raycasting
        this.floorMesh = null;
        this.userDot = null;
        this.userPosition = null;
        this.coordinatorMarkers = [];
        this.particles = null;
        this.clock = new THREE.Clock();
        this.onFloorClick = null;          // callback(pos: Vector3)
        this.onAnimate = null;             // callback(time)

        /* raycaster */
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();

        this._bindEvents();
        this._buildScene();
    }

    /* ========== PUBLIC API ========== */

    setUserPosition(pos) {
        this.userPosition = pos.clone();
        this.userDot.position.set(pos.x, pos.y + 3, pos.z);
        this.userDot.visible = true;
        this.userDot.userData.baseY = pos.y + 3;
        this.controls.autoRotate = false;
    }

    getSeatPosition(section, row, seatNum) {
        const key = `${section}-${row}-${seatNum}`;
        return this.seatMap.get(key)?.pos.clone() ?? null;
    }

    addCoordinatorMarker(id, pos, label) {
        const group = new THREE.Group();
        const geo = new THREE.OctahedronGeometry(1.2, 0);
        const mat = new THREE.MeshPhysicalMaterial({
            color: 0x8b5cf6, emissive: 0x8b5cf6, emissiveIntensity: 0.6,
            metalness: 0.4, roughness: 0.2, transparent: true, opacity: 0.85,
        });
        const mesh = new THREE.Mesh(geo, mat);
        group.add(mesh);
        const light = new THREE.PointLight(0x8b5cf6, 1.5, 12);
        group.add(light);
        group.position.copy(pos);
        group.position.y += 5;
        group.userData = { baseY: pos.y + 5, id, label };
        this.scene.add(group);
        this.coordinatorMarkers.push(group);
        return group;
    }

    pulseCoordinator(id) {
        const m = this.coordinatorMarkers.find(c => c.userData.id === id);
        if (!m) return;
        const mat = m.children[0].material;
        mat.emissiveIntensity = 2;
        setTimeout(() => { mat.emissiveIntensity = 0.6; }, 800);
    }

    resize() {
        const w = window.innerWidth, h = window.innerHeight;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
    }

    /* ========== PRIVATE — BUILD ========== */

    _buildScene() {
        this._addLighting();
        this._createGround();
        this._createField();
        this._createBowl();
        this._createGates();
        this._createRoof();
        this._createUserDot();
        this._createParticles();
        this._precomputeSeats();
        this._animate();
    }

    _addLighting() {
        const amb = new THREE.AmbientLight(0x8892b0, 0.35);
        this.scene.add(amb);

        const dir = new THREE.DirectionalLight(0xccd0ff, 0.8);
        dir.position.set(50, 80, 60);
        dir.castShadow = true;
        dir.shadow.mapSize.set(1024, 1024);
        dir.shadow.camera.near = 10;
        dir.shadow.camera.far = 200;
        dir.shadow.camera.left = -100;
        dir.shadow.camera.right = 100;
        dir.shadow.camera.top = 100;
        dir.shadow.camera.bottom = -100;
        this.scene.add(dir);

        const rim = new THREE.DirectionalLight(0x00f0ff, 0.15);
        rim.position.set(-40, 40, -60);
        this.scene.add(rim);

        const pt1 = new THREE.PointLight(0x00f0ff, 0.6, 120);
        pt1.position.set(70, 35, 0);
        this.scene.add(pt1);
        const pt2 = new THREE.PointLight(0xff00e5, 0.4, 120);
        pt2.position.set(-70, 35, 0);
        this.scene.add(pt2);
    }

    _createGround() {
        const geo = new THREE.CircleGeometry(160, 64);
        const mat = new THREE.MeshStandardMaterial({
            color: 0x050510, metalness: 0.6, roughness: 0.8,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.y = -0.1;
        mesh.receiveShadow = true;
        this.scene.add(mesh);
        this.floorMesh = mesh;

        /* faint grid */
        const gridHelper = new THREE.GridHelper(300, 60, 0x111122, 0x0a0a18);
        gridHelper.position.y = -0.05;
        this.scene.add(gridHelper);
    }

    _createField() {
        const shape = new THREE.Shape();
        const a = 44, b = 29, seg = 64;
        for (let i = 0; i <= seg; i++) {
            const ang = (i / seg) * Math.PI * 2;
            const x = a * Math.cos(ang), y = b * Math.sin(ang);
            i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y);
        }
        const geo = new THREE.ShapeGeometry(shape, 1);
        const mat = new THREE.MeshStandardMaterial({ color: 0x0b3d1c, metalness: 0.05, roughness: 0.95 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.y = 0.05;
        mesh.receiveShadow = true;
        this.scene.add(mesh);

        /* centre circle */
        const circle = new THREE.RingGeometry(7.8, 8.2, 48);
        const cMat = new THREE.MeshBasicMaterial({ color: 0x1a6b3a, side: THREE.DoubleSide });
        const cMesh = new THREE.Mesh(circle, cMat);
        cMesh.rotation.x = -Math.PI / 2;
        cMesh.position.y = 0.08;
        this.scene.add(cMesh);

        /* half-way line */
        const lineGeo = new THREE.PlaneGeometry(0.3, b * 2);
        const lineMat = new THREE.MeshBasicMaterial({ color: 0x1a6b3a });
        const line = new THREE.Mesh(lineGeo, lineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.y = 0.08;
        this.scene.add(line);
    }

    _createBowl() {
        TIERS.forEach((tier, ti) => {
            for (let s = 0; s < SECTIONS; s++) {
                const gateIdx = GATE_ANGLES.findIndex((ga) => {
                    const secAngle = (s / SECTIONS) * Math.PI * 2;
                    return Math.abs(secAngle - ga) < 0.18;
                });
                if (gateIdx !== -1 && ti === 0) continue;

                const geo = this._sectionGeo(tier, s);
                const zone = zoneOf(s);
                const c = ZONE_COLORS[zone];
                const mat = new THREE.MeshStandardMaterial({
                    color: c.base, emissive: c.emissive, emissiveIntensity: 0.12,
                    metalness: 0.55, roughness: 0.45, side: THREE.DoubleSide,
                });
                const mesh = new THREE.Mesh(geo, mat);
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                mesh.userData = { type: 'section', section: s, tier: ti };
                this.scene.add(mesh);
                this.sectionMeshes.push(mesh);

                /* neon edge lines */
                const edgesGeo = new THREE.EdgesGeometry(geo, 30);
                const edgeMat = new THREE.LineBasicMaterial({
                    color: 0x00f0ff, transparent: true, opacity: 0.08,
                });
                this.scene.add(new THREE.LineSegments(edgesGeo, edgeMat));
            }
        });
    }

    _sectionGeo(tier, sectionIdx, res = 24) {
        const gap = 0.04;
        const startAng = (sectionIdx / SECTIONS) * Math.PI * 2 + gap;
        const endAng = ((sectionIdx + 1) / SECTIONS) * Math.PI * 2 - gap;
        const radialSteps = 6;
        const verts = [];
        const indices = [];
        const uvs = [];
        for (let r = 0; r <= radialSteps; r++) {
            const rt = r / radialSteps;
            const cA = tier.innerA + rt * (tier.outerA - tier.innerA);
            const cB = tier.innerB + rt * (tier.outerB - tier.innerB);
            const cY = tier.baseY + rt * (tier.topY - tier.baseY);
            for (let a = 0; a <= res; a++) {
                const at = a / res;
                const ang = startAng + at * (endAng - startAng);
                verts.push(cA * Math.cos(ang), cY, cB * Math.sin(ang));
                uvs.push(at, rt);
            }
        }
        for (let r = 0; r < radialSteps; r++) {
            for (let a = 0; a < res; a++) {
                const cur = r * (res + 1) + a;
                const nxt = cur + res + 1;
                indices.push(cur, nxt, cur + 1, cur + 1, nxt, nxt + 1);
            }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
    }

    _createGates() {
        GATE_ANGLES.forEach((angle, i) => {
            const midA = (TIERS[0].innerA + TIERS[0].outerA) / 2;
            const midB = (TIERS[0].innerB + TIERS[0].outerB) / 2;
            const x = midA * Math.cos(angle);
            const z = midB * Math.sin(angle);
            const group = new THREE.Group();
            const pillarGeo = new THREE.BoxGeometry(1.5, 14, 1.2);
            const pillarMat = new THREE.MeshStandardMaterial({
                color: 0x14142a, emissive: 0x00f0ff, emissiveIntensity: 0.35,
                metalness: 0.8, roughness: 0.2,
            });
            const L = new THREE.Mesh(pillarGeo, pillarMat);
            L.position.set(-4, 7, 0);
            const R = new THREE.Mesh(pillarGeo, pillarMat);
            R.position.set(4, 7, 0);
            const archGeo = new THREE.TorusGeometry(4, 0.5, 8, 20, Math.PI);
            const arch = new THREE.Mesh(archGeo, pillarMat);
            arch.position.set(0, 14, 0);
            arch.rotation.x = Math.PI;
            const glowGeo = new THREE.PlaneGeometry(8, 0.4);
            const glowMat = new THREE.MeshBasicMaterial({
                color: 0x00f0ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide,
            });
            const glowStrip = new THREE.Mesh(glowGeo, glowMat);
            glowStrip.position.y = 0.3;
            const gatePt = new THREE.PointLight(0x00f0ff, 1.2, 25);
            gatePt.position.y = 8;
            group.add(L, R, arch, glowStrip, gatePt);
            group.position.set(x, 0, z);
            group.rotation.y = -angle + Math.PI / 2;
            group.userData = { type: 'gate', label: GATE_LABELS[i], index: i };
            this.scene.add(group);
        });
    }

    _createRoof() {
        const a = 97, b = 75, segments = 64;
        const pts = [];
        for (let i = 0; i <= segments; i++) {
            const ang = (i / segments) * Math.PI * 2;
            pts.push(new THREE.Vector3(a * Math.cos(ang), 34, b * Math.sin(ang)));
        }
        const roofCurve = new THREE.CatmullRomCurve3(pts, true);
        const tubeGeo = new THREE.TubeGeometry(roofCurve, segments, 0.6, 6, true);
        const tubeMat = new THREE.MeshStandardMaterial({
            color: 0x14142a, emissive: 0x00f0ff, emissiveIntensity: 0.15,
            metalness: 0.9, roughness: 0.15, transparent: true, opacity: 0.6,
        });
        this.scene.add(new THREE.Mesh(tubeGeo, tubeMat));

        /* radial spokes */
        for (let i = 0; i < 16; i++) {
            const ang = (i / 16) * Math.PI * 2;
            const inner = new THREE.Vector3(50 * Math.cos(ang), 34, 38 * Math.sin(ang));
            const outer = new THREE.Vector3(a * Math.cos(ang), 34, b * Math.sin(ang));
            const curve = new THREE.LineCurve3(inner, outer);
            const spokeTube = new THREE.TubeGeometry(curve, 1, 0.2, 4, false);
            const spoke = new THREE.Mesh(spokeTube, tubeMat);
            this.scene.add(spoke);
        }
    }

    _createUserDot() {
        const group = new THREE.Group();
        const sphere = new THREE.Mesh(
            new THREE.SphereGeometry(1, 32, 32),
            new THREE.MeshPhysicalMaterial({
                color: 0x00f0ff, emissive: 0x00f0ff, emissiveIntensity: 0.9,
                metalness: 0.3, roughness: 0.1, transparent: true, opacity: 0.92,
                clearcoat: 1, clearcoatRoughness: 0.05,
            }),
        );
        const ring = new THREE.Mesh(
            new THREE.TorusGeometry(1.6, 0.07, 16, 64),
            new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.45 }),
        );
        ring.rotation.x = Math.PI / 2;
        const beam = new THREE.Mesh(
            new THREE.CylinderGeometry(0.04, 0.35, 6, 8),
            new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.15 }),
        );
        beam.position.y = -3;
        const ptLight = new THREE.PointLight(0x00f0ff, 2.5, 18);
        group.add(sphere, ring, beam, ptLight);
        group.visible = false;
        group.userData = { baseY: 3, sphere, ring };
        this.userDot = group;
        this.scene.add(group);
    }

    _createParticles() {
        const count = 800;
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 250;
            positions[i * 3 + 1] = Math.random() * 50;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 200;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        const mat = new THREE.PointsMaterial({
            color: 0x00f0ff, size: 0.25, transparent: true, opacity: 0.4,
            blending: THREE.AdditiveBlending, depthWrite: false,
        });
        this.particles = new THREE.Points(geo, mat);
        this.scene.add(this.particles);
    }

    /* ========== SEAT MAP ========== */

    _precomputeSeats() {
        const rows = 'ABCDEFGHIJKLMNOP'.split('');
        TIERS.forEach((tier, ti) => {
            const rowCount = tier.rows;
            for (let s = 0; s < SECTIONS; s++) {
                const secAngle = ((s + 0.5) / SECTIONS) * Math.PI * 2;
                for (let r = 0; r < rowCount; r++) {
                    const rt = r / rowCount;
                    const cA = tier.innerA + rt * (tier.outerA - tier.innerA);
                    const cB = tier.innerB + rt * (tier.outerB - tier.innerB);
                    const cY = tier.baseY + rt * (tier.topY - tier.baseY);
                    const globalRow = rows[ti * 6 + r] || rows[rows.length - 1];
                    for (let seat = 1; seat <= 30; seat++) {
                        const seatOffset = ((seat - 15.5) / 30) * (1 / SECTIONS) * Math.PI * 2;
                        const ang = secAngle + seatOffset;
                        const pos = new THREE.Vector3(cA * Math.cos(ang), cY, cB * Math.sin(ang));
                        const key = `${s + 1}-${globalRow}-${seat}`;
                        this.seatMap.set(key, { pos, section: s + 1, row: globalRow, seatNum: seat });
                    }
                }
            }
        });
    }

    /* ========== EVENTS ========== */

    _bindEvents() {
        window.addEventListener('resize', () => this.resize());
        this.renderer.domElement.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    }

    _onPointerDown(e) {
        this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        this.raycaster.setFromCamera(this.mouse, this.camera);
        const targets = [this.floorMesh, ...this.sectionMeshes].filter(Boolean);
        const hits = this.raycaster.intersectObjects(targets, false);
        if (hits.length > 0) {
            const pt = hits[0].point;
            this.setUserPosition(pt);
            if (this.onFloorClick) this.onFloorClick(pt);
        }
    }

    /* ========== ANIMATION LOOP ========== */

    _animate() {
        requestAnimationFrame(() => this._animate());
        const t = this.clock.getElapsedTime();
        this.controls.update();

        /* floating user dot */
        if (this.userDot.visible) {
            const base = this.userDot.userData.baseY;
            this.userDot.position.y = base + Math.sin(t * 2) * 0.5;
            this.userDot.userData.ring.rotation.z = t * 0.6;
            this.userDot.userData.ring.scale.setScalar(1 + Math.sin(t * 3) * 0.08);
        }

        /* coordinator hover */
        this.coordinatorMarkers.forEach((m, i) => {
            m.position.y = m.userData.baseY + Math.sin(t * 1.4 + i * 1.2) * 0.45;
            m.children[0].rotation.y = t * 0.4 + i;
        });

        /* particles drift */
        if (this.particles) {
            this.particles.rotation.y = t * 0.015;
            const pos = this.particles.geometry.attributes.position.array;
            for (let i = 1; i < pos.length; i += 3) {
                pos[i] += Math.sin(t * 0.5 + i) * 0.003;
            }
            this.particles.geometry.attributes.position.needsUpdate = true;
        }

        if (this.onAnimate) this.onAnimate(t);

        this.renderer.render(this.scene, this.camera);
    }
}
