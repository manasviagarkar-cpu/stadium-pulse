// ============================================
// THE STADIUM PULSE — Anti-Gravity Path Ribbons
// ============================================
import * as THREE from 'three';

const PATH_VERTEX = `
varying vec2 vUv;
void main(){
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
}`;

const PATH_FRAGMENT = `
uniform float uTime;
uniform vec3 uColor1;
uniform vec3 uColor2;
varying vec2 vUv;
void main(){
    float travel = fract(vUv.x * 4.0 - uTime * 0.8);
    float pulse  = smoothstep(0.0, 0.15, travel) * (1.0 - smoothstep(0.35, 0.5, travel));
    vec3 col     = mix(uColor1, uColor2, vUv.x);
    float core   = 0.55 + pulse * 0.45;
    float edge   = 1.0 - abs(vUv.y - 0.5) * 2.0;
    float alpha  = core * pow(edge, 0.6) * 0.85;
    gl_FragColor = vec4(col * core * 1.4, alpha);
}`;

export class Pathfinder {
    constructor(scene) {
        this.scene = scene;
        this.pathGroup = new THREE.Group();
        this.scene.add(this.pathGroup);
        this.guideOrb = null;
        this.currentCurve = null;
        this.material = null;
        this.progress = 0;
        this._createGuideOrb();
    }

    /** Generate a floating Bézier ribbon between two points */
    generatePath(startPos, endPos) {
        this.clearPath();
        const hoverY = 4;
        const s = startPos.clone(); s.y += hoverY;
        const e = endPos.clone();   e.y += hoverY;
        const mid = new THREE.Vector3().addVectors(s, e).multiplyScalar(0.5);
        mid.y += 12 + s.distanceTo(e) * 0.08;
        const dir = new THREE.Vector3().subVectors(e, s);
        const perp = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(dir.length() * 0.15);
        const cp1 = s.clone().lerp(mid, 0.33).add(perp);
        cp1.y = s.y + (mid.y - s.y) * 0.6;
        const cp2 = mid.clone().lerp(e, 0.33).sub(perp);
        cp2.y = e.y + (mid.y - e.y) * 0.5;
        this.currentCurve = new THREE.CubicBezierCurve3(s, cp1, cp2, e);
        const tubeGeo = new THREE.TubeGeometry(this.currentCurve, 120, 0.45, 12, false);
        this.material = new THREE.ShaderMaterial({
            uniforms: {
                uTime:   { value: 0 },
                uColor1: { value: new THREE.Color(0x00f0ff) },
                uColor2: { value: new THREE.Color(0xff00e5) },
            },
            vertexShader: PATH_VERTEX,
            fragmentShader: PATH_FRAGMENT,
            transparent: true,
            side: THREE.DoubleSide,
            depthWrite: false,
        });
        const tube = new THREE.Mesh(tubeGeo, this.material);
        this.pathGroup.add(tube);

        /* faint glow tube */
        const glowMat = new THREE.MeshBasicMaterial({
            color: 0x00f0ff, transparent: true, opacity: 0.06,
            side: THREE.DoubleSide, depthWrite: false,
        });
        const glowTube = new THREE.Mesh(
            new THREE.TubeGeometry(this.currentCurve, 80, 1.2, 8, false), glowMat,
        );
        this.pathGroup.add(glowTube);

        /* point lights along path */
        for (let i = 0; i <= 4; i++) {
            const pt = this.currentCurve.getPoint(i / 4);
            const pl = new THREE.PointLight(0x00f0ff, 0.6, 14);
            pl.position.copy(pt);
            this.pathGroup.add(pl);
        }

        this.guideOrb.visible = true;
        this.progress = 0;
    }

    clearPath() {
        while (this.pathGroup.children.length) {
            const c = this.pathGroup.children[0];
            if (c.geometry) c.geometry.dispose();
            if (c.material) {
                if (Array.isArray(c.material)) c.material.forEach(m => m.dispose());
                else c.material.dispose();
            }
            this.pathGroup.remove(c);
        }
        if (this.guideOrb) this.guideOrb.visible = false;
        this.currentCurve = null;
        this.material = null;
    }

    update(time) {
        if (!this.currentCurve) return;
        if (this.material) this.material.uniforms.uTime.value = time;
        this.progress = (this.progress + 0.001) % 1;
        const pt = this.currentCurve.getPoint(this.progress);
        this.guideOrb.position.copy(pt);
        this.guideOrb.children[0].rotation.y = time * 2;
        this.guideOrb.children[0].rotation.x = time * 1.3;
    }

    _createGuideOrb() {
        const g = new THREE.Group();
        const ico = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.55, 1),
            new THREE.MeshPhysicalMaterial({
                color: 0x00f0ff, emissive: 0x00f0ff, emissiveIntensity: 1.2,
                metalness: 0.2, roughness: 0, transparent: true, opacity: 0.9,
                wireframe: true,
            }),
        );
        g.add(ico);
        const light = new THREE.PointLight(0x00f0ff, 2, 10);
        g.add(light);
        g.visible = false;
        this.guideOrb = g;
        this.scene.add(g);
    }
}
