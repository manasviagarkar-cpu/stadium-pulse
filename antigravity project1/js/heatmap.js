// ============================================
// THE STADIUM PULSE — Crowd Heatmap Overlay
// ============================================
import * as THREE from 'three';

const ZONES = [
    { id: 'washroom-N',  label: 'Washroom North',  cx: 0,   cz: -55, r: 10 },
    { id: 'washroom-S',  label: 'Washroom South',  cx: 0,   cz: 55,  r: 10 },
    { id: 'food-E',      label: 'Food Court East',  cx: 60,  cz: 0,   r: 14 },
    { id: 'food-W',      label: 'Food Court West',  cx: -60, cz: 0,   r: 14 },
    { id: 'merch-NE',    label: 'Merchandise NE',   cx: 50,  cz: -40, r: 9 },
    { id: 'merch-SW',    label: 'Merchandise SW',   cx: -50, cz: 40,  r: 9 },
    { id: 'firstaid',    label: 'First Aid',        cx: -40, cz: -45, r: 7 },
    { id: 'vip-lounge',  label: 'VIP Lounge',       cx: 45,  cz: 45,  r: 11 },
];

function densityColor(level) {
    if (level < 0.3) return new THREE.Color(0x00ff88);
    if (level < 0.55) return new THREE.Color(0xaaff00);
    if (level < 0.75) return new THREE.Color(0xffaa00);
    return new THREE.Color(0xff4444);
}

export class Heatmap {
    constructor(scene) {
        this.scene = scene;
        this.group = new THREE.Group();
        this.group.visible = false;
        this.scene.add(this.group);
        this.zones = [];
        this._build();
    }

    toggle() {
        this.group.visible = !this.group.visible;
        return this.group.visible;
    }

    show()  { this.group.visible = true; }
    hide()  { this.group.visible = false; }
    get visible() { return this.group.visible; }

    /** Returns array of { id, label, level } */
    getLevels() {
        return this.zones.map(z => ({ id: z.id, label: z.label, level: z.level }));
    }

    update(time) {
        this.zones.forEach((z, i) => {
            const prev = z.level;
            const target = 0.2 + Math.abs(Math.sin(time * 0.3 + i * 1.7)) * 0.7;
            z.level += (target - z.level) * 0.02;
            const col = densityColor(z.level);
            z.mesh.material.color.copy(col);
            z.mesh.material.opacity = 0.12 + z.level * 0.18;
            z.ring.material.color.copy(col);
            z.ring.material.opacity = 0.25 + z.level * 0.35;
            z.ring.scale.setScalar(1 + Math.sin(time * 2 + i) * 0.05);
        });
    }

    _build() {
        ZONES.forEach((def) => {
            const level = Math.random();
            const col = densityColor(level);
            const geo = new THREE.CircleGeometry(def.r, 32);
            const mat = new THREE.MeshBasicMaterial({
                color: col, transparent: true, opacity: 0.15,
                side: THREE.DoubleSide, depthWrite: false,
            });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.rotation.x = -Math.PI / 2;
            mesh.position.set(def.cx, 0.2, def.cz);

            const ringGeo = new THREE.RingGeometry(def.r - 0.3, def.r, 48);
            const ringMat = new THREE.MeshBasicMaterial({
                color: col, transparent: true, opacity: 0.4,
                side: THREE.DoubleSide, depthWrite: false,
            });
            const ring = new THREE.Mesh(ringGeo, ringMat);
            ring.rotation.x = -Math.PI / 2;
            ring.position.set(def.cx, 0.25, def.cz);

            this.group.add(mesh, ring);
            this.zones.push({ ...def, level, mesh, ring });
        });
    }
}
