// ============================================
// THE STADIUM PULSE — Main Application Controller
// ============================================
import * as THREE from 'three';
import { Stadium3D } from './stadium3d.js';
import { Pathfinder } from './pathfinder.js';
import { Heatmap } from './heatmap.js';
import { UI } from './ui.js';
import { CoordinatorService } from './firebase-integration.js';
import { OfflineCache, registerSW } from './offline.js';

/* ============ Ticket Database ============ */
const TICKETS = {
    'TKT-2024-A5-R3-018': { gate: 'Gate A', section: 5,  row: 'C', seatNum: 18 },
    'TKT-2024-B2-RE-005': { gate: 'Gate B', section: 2,  row: 'E', seatNum: 5 },
    'TKT-2024-C8-RJ-022': { gate: 'Gate C', section: 8,  row: 'J', seatNum: 22 },
    'TKT-2024-D12-RB-010':{ gate: 'Gate D', section: 12, row: 'B', seatNum: 10 },
    'TKT-2024-A15-RF-027':{ gate: 'Gate A', section: 15, row: 'F', seatNum: 27 },
    'TKT-2024-B9-RH-003': { gate: 'Gate B', section: 9,  row: 'H', seatNum: 3 },
};

class App {
    constructor() {
        this.stadium   = null;
        this.pathfinder = null;
        this.heatmap   = null;
        this.ui        = null;
        this.coords    = null;
        this.cache     = null;
        this.activeSeat = null;
        this._init();
    }

    async _init() {
        /* 1. Service Worker */
        registerSW();

        /* 2. Offline cache */
        this.cache = new OfflineCache();
        this.cache.onStatusChange = (online) => {
            this.ui.setNetworkStatus(online);
            this.ui.notify(
                online ? '🟢 Back Online' : '🔴 Offline Mode',
                online ? 'Real-time data restored.' : 'Using cached map data. Navigation still works!',
                online ? 'success' : 'warn',
            );
        };

        /* 3. UI */
        this.ui = new UI();
        this.ui.onValidateTicket = (id) => this._validateTicket(id);
        this.ui.onNavigate       = (info) => this._navigateToSeat(info);
        this.ui.onSummon         = (id) => this._summonCoordinator(id);
        this.ui.onHeatmapToggle  = () => this._toggleHeatmap();

        /* 4. Three.js Stadium */
        const canvas = document.getElementById('stadium-canvas');
        this.stadium = new Stadium3D(canvas);
        this.stadium.onFloorClick = (pos) => this._onFloorClick(pos);

        /* 5. Pathfinder */
        this.pathfinder = new Pathfinder(this.stadium.scene);

        /* 6. Heatmap */
        this.heatmap = new Heatmap(this.stadium.scene);

        /* 7. Animation hook */
        this.stadium.onAnimate = (t) => {
            this.pathfinder.update(t);
            if (this.heatmap.visible) this.heatmap.update(t);
        };

        /* 8. Coordinator service */
        this.coords = new CoordinatorService();
        this.coords.onSummonAck = ({ staffId, eta, name }) => {
            this.ui.notify('✅ Coordinator Dispatched', `${name} is on their way! ETA ≈ ${eta}s`, 'success');
            this.stadium.pulseCoordinator(staffId);
            this.ui.renderCoordinators(this.coords.getStaff());
        };
        this.coords.onUpdate = (list) => this.ui.renderCoordinators(list);
        this.ui.renderCoordinators(this.coords.getStaff());

        /* 9. Place coordinator markers on map */
        this._placeCoordinators();

        /* 10. Cache seat map for offline */
        try { await this.cache.cacheSeatMap(this.stadium.seatMap); } catch(_) {}

        /* 11. Hide loading after short delay */
        setTimeout(() => this.ui.hideLoading(), 2800);
    }

    /* ============ Ticket Validation ============ */

    _validateTicket(raw) {
        const info = TICKETS[raw];
        if (!info) return null;
        return { ...info };
    }

    /* ============ Navigation ============ */

    _navigateToSeat(info) {
        const seatPos = this.stadium.getSeatPosition(info.section, info.row, info.seatNum);
        if (!seatPos) {
            this.ui.notify('⚠️ Seat Not Found', 'Could not locate seat on map.', 'warn');
            return;
        }
        this.activeSeat = { ...info, pos: seatPos };

        /* If no user position, place near the nearest gate */
        if (!this.stadium.userPosition) {
            const gateMap = { 'Gate A': 0, 'Gate B': Math.PI/2, 'Gate C': Math.PI, 'Gate D': Math.PI*1.5 };
            const ang = gateMap[info.gate] ?? 0;
            const gx = 58 * Math.cos(ang), gz = 42 * Math.sin(ang);
            const gatePos = new THREE.Vector3(gx, 1, gz);
            this.stadium.setUserPosition(gatePos);
            this.ui.updatePosition(gx, gz);
        }

        this.pathfinder.generatePath(this.stadium.userPosition, seatPos);
        this.ui.setBreadcrumb(info.gate, info.section, info.row, info.seatNum);
        this.ui.notify('🚀 Path Generated', `Follow the energy ribbon to Section ${info.section}, Row ${info.row}, Seat ${info.seatNum}`, 'info');

        /* smooth camera look at midpoint */
        const mid = new THREE.Vector3().addVectors(this.stadium.userPosition, seatPos).multiplyScalar(0.5);
        this.stadium.controls.target.lerp(mid, 0.5);
    }

    /* ============ Floor Click ============ */

    _onFloorClick(pos) {
        this.ui.updatePosition(pos.x, pos.z);
        /* if we have an active seat, regenerate path from new position */
        if (this.activeSeat) {
            this.pathfinder.generatePath(pos, this.activeSeat.pos);
            this.ui.notify('📍 Position Updated', 'Path recalculated from new location.', 'info');
        }
    }

    /* ============ Coordinator Summon ============ */

    _summonCoordinator(staffId) {
        const result = this.coords.summon(staffId);
        if (result) {
            this.ui.notify('📡 Summoning…', `Pinging ${result.name}…`, 'info');
            this.ui.renderCoordinators(this.coords.getStaff());
            this.stadium.pulseCoordinator(staffId);
        } else {
            this.ui.notify('⚠️ Unavailable', 'This coordinator is currently busy.', 'warn');
        }
    }

    /* ============ Heatmap Toggle ============ */

    _toggleHeatmap() {
        const visible = this.heatmap.toggle();
        this.ui.notify(
            visible ? '🌡️ Heatmap ON' : '🌡️ Heatmap OFF',
            visible ? 'Showing real-time crowd density.' : 'Crowd overlay hidden.',
            'info',
        );
    }

    /* ============ Coordinator Markers ============ */

    _placeCoordinators() {
        const staff = this.coords.getStaff();
        staff.forEach((s) => {
            const secAngle = ((s.section - 0.5) / 16) * Math.PI * 2;
            const a = 58, b = 42;
            const pos = new THREE.Vector3(a * Math.cos(secAngle), 1, b * Math.sin(secAngle));
            this.stadium.addCoordinatorMarker(s.id, pos, s.name);
        });
    }
}

/* ============ BOOT ============ */
window.addEventListener('DOMContentLoaded', () => new App());
