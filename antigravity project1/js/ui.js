// ============================================
// THE STADIUM PULSE — UI Panel Manager
// ============================================

const AMENITIES = [
    { icon: '🚻', name: 'Washrooms North',   dist: '45m', crowd: 'low',  zone: 'washroom-N' },
    { icon: '🚻', name: 'Washrooms South',   dist: '80m', crowd: 'med',  zone: 'washroom-S' },
    { icon: '🍔', name: 'Food Court East',    dist: '60m', crowd: 'high', zone: 'food-E' },
    { icon: '🍕', name: 'Food Court West',    dist: '95m', crowd: 'med',  zone: 'food-W' },
    { icon: '🛍️', name: 'Merchandise NE',     dist: '55m', crowd: 'low',  zone: 'merch-NE' },
    { icon: '🏥', name: 'First Aid',          dist: '70m', crowd: 'low',  zone: 'firstaid' },
    { icon: '⭐', name: 'VIP Lounge',         dist: '110m',crowd: 'low',  zone: 'vip-lounge' },
    { icon: 'ℹ️', name: 'Info Desk',           dist: '40m', crowd: 'med',  zone: 'merch-SW' },
];

export class UI {
    constructor() {
        /* cache DOM */
        this.loadingScreen    = document.getElementById('loading-screen');
        this.ticketModal      = document.getElementById('ticket-modal');
        this.ticketInput      = document.getElementById('ticket-input');
        this.btnValidate      = document.getElementById('btn-validate');
        this.ticketResult     = document.getElementById('ticket-result');
        this.btnNavigate      = document.getElementById('btn-navigate');
        this.zoneDrawer       = document.getElementById('zone-drawer');
        this.amenitiesGrid    = document.getElementById('amenities-grid');
        this.coordSidebar     = document.getElementById('coordinator-sidebar');
        this.coordList        = document.getElementById('coordinator-list');
        this.breadcrumb       = document.getElementById('breadcrumb');
        this.positionInfo     = document.getElementById('position-info');
        this.posCoords        = document.getElementById('position-coords');
        this.networkStatus    = document.getElementById('network-status');
        this.notiContainer    = document.getElementById('notification-container');
        this.instructionTip   = document.getElementById('instruction-tip');

        /* callbacks */
        this.onValidateTicket = null;  // (ticketId) => seatInfo | null
        this.onNavigate       = null;  // (seatInfo) => void
        this.onSummon         = null;  // (staffId) => void
        this.onHeatmapToggle  = null;  // () => void

        this._currentSeat = null;
        this._bindButtons();
        this._populateAmenities();
    }

    /* ========== PUBLIC ========== */

    hideLoading() {
        this.loadingScreen.classList.add('hide');
    }

    showTicketModal()  { this.ticketModal.classList.remove('hidden'); }
    hideTicketModal()  { this.ticketModal.classList.add('hidden'); this._resetTicket(); }

    showZoneDrawer()   { this.zoneDrawer.classList.remove('hidden'); }
    hideZoneDrawer()   { this.zoneDrawer.classList.add('hidden'); }
    toggleZoneDrawer() { this.zoneDrawer.classList.toggle('hidden'); }

    showCoordSidebar()  { this.coordSidebar.classList.remove('hidden'); }
    hideCoordSidebar()  { this.coordSidebar.classList.add('hidden'); }
    toggleCoordSidebar(){ this.coordSidebar.classList.toggle('hidden'); }

    setNetworkStatus(online) {
        this.networkStatus.className = 'status-indicator ' + (online ? 'online' : 'offline');
        this.networkStatus.querySelector('.status-text').textContent = online ? 'Online' : 'Offline';
    }

    updatePosition(x, z) {
        this.positionInfo.classList.remove('hidden');
        this.posCoords.textContent = `X ${x.toFixed(0)}  Z ${z.toFixed(0)}`;
        this.instructionTip.classList.add('hide');
    }

    setBreadcrumb(gate, section, row, seat) {
        this.breadcrumb.classList.remove('hidden');
        document.getElementById('crumb-gate').textContent = gate;
        document.getElementById('crumb-section').textContent = `S${section}`;
        document.getElementById('crumb-row').textContent = `R${row}`;
        document.getElementById('crumb-seat').textContent = `#${seat}`;
    }

    renderCoordinators(staffList) {
        this.coordList.innerHTML = '';
        staffList.forEach((s) => {
            const card = document.createElement('div');
            card.className = 'coordinator-card';
            card.innerHTML = `
                <div class="coord-avatar">${s.emoji}</div>
                <div class="coord-info">
                    <div class="coord-name">${s.name}</div>
                    <div class="coord-role">${s.role}</div>
                    <div class="coord-status">
                        <span class="coord-status-dot ${s.available ? 'available' : 'busy'}"></span>
                        <span>${s.available ? 'Available' : (s.summoned ? 'En Route' : 'Busy')}</span>
                    </div>
                </div>
                <button class="summon-btn ${s.summoned ? 'summoned' : ''}" data-id="${s.id}"
                        ${!s.available ? 'disabled' : ''}>${s.summoned ? '✓ SENT' : 'SUMMON'}</button>
            `;
            card.querySelector('.summon-btn').addEventListener('click', (e) => {
                if (this.onSummon) this.onSummon(s.id);
            });
            this.coordList.appendChild(card);
        });
    }

    notify(title, body, type = 'info') {
        const el = document.createElement('div');
        el.className = `notification ${type}`;
        el.innerHTML = `<div class="noti-title">${title}</div><div class="noti-body">${body}</div>`;
        this.notiContainer.prepend(el);
        setTimeout(() => { el.classList.add('exit'); }, 4000);
        setTimeout(() => { el.remove(); }, 4500);
    }

    /* ========== PRIVATE ========== */

    _bindButtons() {
        document.getElementById('btn-ticket').addEventListener('click', () => this.showTicketModal());
        document.getElementById('ticket-modal-close').addEventListener('click', () => this.hideTicketModal());
        this.ticketModal.addEventListener('click', (e) => { if (e.target === this.ticketModal) this.hideTicketModal(); });

        this.btnValidate.addEventListener('click', () => this._validate());
        this.ticketInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') this._validate(); });
        this.btnNavigate.addEventListener('click', () => {
            if (this._currentSeat && this.onNavigate) this.onNavigate(this._currentSeat);
            this.hideTicketModal();
        });

        document.getElementById('btn-zone-drawer').addEventListener('click', () => this.toggleZoneDrawer());
        document.getElementById('btn-coordinator').addEventListener('click', () => this.toggleCoordSidebar());
        document.getElementById('sidebar-close').addEventListener('click', () => this.hideCoordSidebar());

        document.getElementById('btn-heatmap').addEventListener('click', () => {
            document.getElementById('btn-heatmap').classList.toggle('active');
            if (this.onHeatmapToggle) this.onHeatmapToggle();
        });
    }

    _validate() {
        const raw = this.ticketInput.value.trim().toUpperCase();
        if (!raw) return;
        const loader = this.btnValidate.querySelector('.btn-loader');
        const text = this.btnValidate.querySelector('.btn-text');
        loader.classList.remove('hidden');
        text.textContent = 'VALIDATING…';
        setTimeout(() => {
            loader.classList.add('hidden');
            const seat = this.onValidateTicket ? this.onValidateTicket(raw) : null;
            if (seat) {
                this._currentSeat = seat;
                text.textContent = 'VALIDATE TICKET';
                document.getElementById('result-gate').textContent = seat.gate;
                document.getElementById('result-section').textContent = seat.section;
                document.getElementById('result-row').textContent = seat.row;
                document.getElementById('result-seat').textContent = seat.seatNum;
                this.ticketResult.classList.remove('hidden');
            } else {
                text.textContent = 'VALIDATE TICKET';
                this.notify('❌ Invalid Ticket', 'No matching seat found. Check your Ticket ID.', 'warn');
            }
        }, 900);
    }

    _resetTicket() {
        this.ticketResult.classList.add('hidden');
        this.ticketInput.value = '';
        this._currentSeat = null;
    }

    _populateAmenities() {
        AMENITIES.forEach((a) => {
            const card = document.createElement('div');
            card.className = 'amenity-card';
            card.innerHTML = `
                <div class="amenity-icon">${a.icon}</div>
                <div class="amenity-name">${a.name}</div>
                <div class="amenity-dist">${a.dist} away</div>
                <span class="amenity-crowd crowd-${a.crowd}">${a.crowd.toUpperCase()}</span>
            `;
            this.amenitiesGrid.appendChild(card);
        });
    }
}
