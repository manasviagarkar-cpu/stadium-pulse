// ============================================
// THE STADIUM PULSE — Simulated Firebase / Coordinators
// ============================================

const STAFF = [
    { id: 'c1', name: 'Arun Mehta',    role: 'Zone Supervisor', available: true,  emoji: '👨‍💼', section: 3 },
    { id: 'c2', name: 'Priya Sharma',  role: 'Guest Relations', available: true,  emoji: '👩‍💼', section: 7 },
    { id: 'c3', name: 'Dev Kapoor',    role: 'Security Lead',   available: false, emoji: '🧑‍✈️', section: 11 },
    { id: 'c4', name: 'Neha Singh',    role: 'Medical Officer', available: true,  emoji: '👩‍⚕️', section: 14 },
    { id: 'c5', name: 'Ravi Verma',    role: 'Usher',           available: true,  emoji: '🧑‍🤝‍🧑', section: 1 },
];

export class CoordinatorService {
    constructor() {
        this.staff = JSON.parse(JSON.stringify(STAFF));
        this.onSummonAck = null;   // callback({ staffId, eta })
        this.onUpdate = null;      // callback(staffList)
        this._startSimulation();
    }

    getStaff() { return this.staff; }

    summon(staffId) {
        const s = this.staff.find(x => x.id === staffId);
        if (!s || !s.available) return null;
        s.available = false;
        s.summoned = true;
        const eta = 30 + Math.floor(Math.random() * 90);
        /* simulate acknowledgement after 1-2 s */
        setTimeout(() => {
            if (this.onSummonAck) this.onSummonAck({ staffId, eta, name: s.name });
        }, 1000 + Math.random() * 1000);
        /* re-available after eta */
        setTimeout(() => {
            s.available = true;
            s.summoned = false;
            if (this.onUpdate) this.onUpdate(this.staff);
        }, eta * 1000);
        return { eta, name: s.name };
    }

    /** Simulated crowd density feed */
    getCrowdLevels() {
        return {
            'washroom-N': Math.random(),
            'washroom-S': Math.random(),
            'food-E':     Math.random(),
            'food-W':     Math.random(),
            'merch-NE':   Math.random(),
            'merch-SW':   Math.random(),
            'firstaid':   Math.random(),
            'vip-lounge': Math.random(),
        };
    }

    _startSimulation() {
        setInterval(() => {
            /* randomly toggle availability */
            const idx = Math.floor(Math.random() * this.staff.length);
            const s = this.staff[idx];
            if (!s.summoned) {
                s.available = Math.random() > 0.3;
                if (this.onUpdate) this.onUpdate(this.staff);
            }
        }, 8000);
    }
}
