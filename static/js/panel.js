const PanelManager = {
    panel: null,
    header: null,
    resizer: null,
    isDragging: false,
    isResizing: false,
    startX: 0,
    startY: 0,
    initialLeft: 0,
    initialTop: 0,
    initialWidth: 0,
    initialHeight: 0,

    init() {
        this.panel = document.getElementById('detailsPanel');
        this.header = document.getElementById('detailsPanelHeader');
        this.resizer = document.querySelector('.resize-handle');

        this.initDrag();
        this.initResize();
    },

    initDrag() {
        this.header.onmousedown = (e) => {
            if (e.target.closest('.close-panel-btn')) return;

            this.isDragging = true;
            this.startX = e.clientX;
            this.startY = e.clientY;

            const rect = this.panel.getBoundingClientRect();
            this.initialLeft = rect.left;
            this.initialTop = rect.top;

            document.addEventListener('mousemove', this.onDrag);
            document.addEventListener('mouseup', this.stopDrag);
        };
    },

    onDrag: (e) => {
        if (!PanelManager.isDragging) return;

        const dx = e.clientX - PanelManager.startX;
        const dy = e.clientY - PanelManager.startY;

        PanelManager.panel.style.left = `${PanelManager.initialLeft + dx}px`;
        PanelManager.panel.style.top = `${PanelManager.initialTop + dy}px`;
        PanelManager.panel.style.bottom = 'auto';
        PanelManager.panel.style.right = 'auto';
    },

    stopDrag: () => {
        PanelManager.isDragging = false;
        document.removeEventListener('mousemove', PanelManager.onDrag);
        document.removeEventListener('mouseup', PanelManager.stopDrag);
    },

    initResize() {
        this.resizer.onmousedown = (e) => {
            e.stopPropagation();
            this.isResizing = true;
            this.startX = e.clientX;
            this.startY = e.clientY;

            const rect = this.panel.getBoundingClientRect();
            this.initialWidth = rect.width;
            this.initialHeight = rect.height;

            document.addEventListener('mousemove', this.onResize);
            document.addEventListener('mouseup', this.stopResize);
        };
    },

    onResize: (e) => {
        if (!PanelManager.isResizing) return;

        const dx = e.clientX - PanelManager.startX;
        const dy = e.clientY - PanelManager.startY;

        PanelManager.panel.style.width = `${Math.max(300, PanelManager.initialWidth + dx)}px`;
        PanelManager.panel.style.height = 'auto';

        const newHeight = PanelManager.initialHeight + dy;
        if (newHeight > 200) {
             document.querySelector('.detail-content-scroll').style.maxHeight = `${newHeight - 50}px`;
        }
    },

    stopResize: () => {
        PanelManager.isResizing = false;
        document.removeEventListener('mousemove', PanelManager.onResize);
        document.removeEventListener('mouseup', PanelManager.stopResize);
    }
};