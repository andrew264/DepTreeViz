let activeTargets = new Map();
let currentGraphData = [];
let loadedDetails = {};
let scanPollInterval = null;
let renderDebounceTimer = null;

document.addEventListener('DOMContentLoaded', () => {
    const savedRoots = localStorage.getItem('viz_roots');
    if (savedRoots) document.getElementById('rootsInput').value = savedRoots;

    setupEvents();
    if(UI.init) UI.init();
    if(PanelManager.init) PanelManager.init();
});

function setupEvents() {
    document.getElementById('settingsTrigger').onclick = () => {
        document.getElementById('configModal').style.display = 'flex';
    };
    document.querySelector('.close-modal').onclick = () => {
        document.getElementById('configModal').style.display = 'none';
    };

    document.getElementById('scanBtn').onclick = runScan;

    document.getElementById('right-toggle').onclick = () => {
        const sb = document.getElementById('right-sidebar');
        sb.classList.toggle('collapsed');
        setTimeout(resizeGraph, 250);
    };

    document.getElementById('searchInput').oninput = debounce(async (e) => {
        const q = e.target.value;
        const isSymbolMode = document.getElementById('searchModeSymbol').checked;

        if (q.length < 2) {
            document.getElementById('searchResults').style.display = 'none';
            return;
        }

        let res;
        if (isSymbolMode) {
             res = await API.searchSymbols(q);
        } else {
             res = await API.search(q);
        }

        UI.renderSearchResults(res, (item) => {
            addTarget(item.path, item.filename, item);
            document.getElementById('searchResults').style.display = 'none';
            document.getElementById('searchInput').value = '';
        }, activeTargets);
    }, 300);

    document.getElementById('upstreamDepth').onchange = triggerAutoRender;
    document.getElementById('downstreamDepth').onchange = triggerAutoRender;
    document.getElementById('toggleSymlinks').onchange = () => {
        if(currentGraphData.length) renderGraph(currentGraphData, 'cy', activeTargets, loadedDetails, onNodeTap, onNodeContext);
    };
    document.getElementById('toggleMissing').onchange = () => {
        if(currentGraphData.length) renderGraph(currentGraphData, 'cy', activeTargets, loadedDetails, onNodeTap, onNodeContext);
    };
    document.getElementById('resetViewBtn').onclick = fitGraph;
    document.getElementById('clearTargetsBtn').onclick = () => {
        if(confirm('Clear targets?')) {
            activeTargets.clear();
            UI.renderTargets(activeTargets, removeTarget, toggleTarget);
            renderGraph([], 'cy', activeTargets, loadedDetails);
            document.getElementById('detailsPanel').style.display = 'none';
        }
    };

    document.getElementById('ctxAddToTargets').onclick = () => {
        const m = document.getElementById('contextMenu');
        addTarget(m.dataset.path, m.dataset.filename);
        m.style.display = 'none';
    };

    document.addEventListener('click', e => {
        if (!e.target.closest('.search-overlay')) document.getElementById('searchResults').style.display = 'none';
        if (!e.target.closest('#contextMenu')) document.getElementById('contextMenu').style.display = 'none';
        if (e.target === document.getElementById('configModal')) document.getElementById('configModal').style.display = 'none';
    });

    document.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
            e.preventDefault();
            document.getElementById('searchInput').focus();
        }
        if (e.key === 'Escape') {
            document.querySelectorAll('.modal, .floating-panel').forEach(el => el.style.display = 'none');
            document.getElementById('searchResults').style.display = 'none';
        }
    });
}

async function runScan() {
    const roots = document.getElementById('rootsInput').value.split('\n').filter(l => l.trim());
    if (!roots.length) return alert("No roots provided");

    localStorage.setItem('viz_roots', document.getElementById('rootsInput').value);
    document.getElementById('configModal').style.display = 'none';
    document.getElementById('loadingOverlay').style.display = 'flex';

    try {
        await API.scan(roots);
        pollScan();
    } catch(e) {
        alert(e.message);
        document.getElementById('loadingOverlay').style.display = 'none';
    }
}

function pollScan() {
    if (scanPollInterval) clearInterval(scanPollInterval);
    scanPollInterval = setInterval(async () => {
        const s = await API.getStatus();
        if (s.status === 'IDLE') {
            clearInterval(scanPollInterval);
            document.getElementById('loadingOverlay').style.display = 'none';
        } else {
            document.getElementById('loadingText').textContent = s.message + (s.total ? ` (${Math.round(s.processed/s.total*100)}%)` : '');
        }
    }, 1000);
}

function addTarget(path, filename, meta={}) {
    if (!activeTargets.has(path)) {
        activeTargets.set(path, {
            filename,
            enabled: true,
            bitness: meta.bitness,
            is_symlink: meta.is_symlink
        });
        UI.renderTargets(activeTargets, removeTarget, toggleTarget);
        triggerAutoRender();
    }
}

function removeTarget(path) {
    activeTargets.delete(path);
    UI.renderTargets(activeTargets, removeTarget, toggleTarget);
    triggerAutoRender();
}

function toggleTarget(path, val) {
    if (activeTargets.has(path)) {
        activeTargets.get(path).enabled = val;
        triggerAutoRender();
    }
}

function triggerAutoRender() {
    if (renderDebounceTimer) clearTimeout(renderDebounceTimer);
    renderDebounceTimer = setTimeout(updateGraph, 500);
}

async function updateGraph() {
    const targets = Array.from(activeTargets.entries()).filter(([k,v]) => v.enabled).map(([k,v]) => k);
    if (!targets.length) {
        renderGraph([], 'cy', activeTargets, loadedDetails);
        return;
    }

    const up = parseInt(document.getElementById('upstreamDepth').value) || 1;
    const down = parseInt(document.getElementById('downstreamDepth').value) || 1;

    try {
        const data = await API.getGraph(targets, up, down);
        currentGraphData = data.files;
        loadedDetails = {};
        currentGraphData.forEach(f => loadedDetails[f.path] = f);
        const cyInst = renderGraph(currentGraphData, 'cy', activeTargets, loadedDetails, onNodeTap, onNodeContext);

        if(cyInst) {
            cyInst.on('tap', 'edge', (evt) => {
                const edge = evt.target;
                const src = edge.source().id();
                const tgt = edge.target().id();
                if (!edge.target().data('type') || edge.target().data('type') === 'file' || edge.target().data('type') === 'symlink') {
                     UI.showEdgeDetails(src, tgt);
                }
            });
        }
    } catch(e) {
        console.error(e);
    }
}

function onNodeTap(evt) {
    const node = evt.target;
    if (node.data('type') === 'missing') return;
    const f = loadedDetails[node.id()] || {
        filename: node.data('label'),
        path: node.id(),
        bitness: node.data('bitness')
    };
    UI.updateDetailsPanel(f, loadedDetails, addTarget);
}

function onNodeContext(evt) {
    const node = evt.target;
    if (node.data('type') === 'missing') return;
    const m = document.getElementById('contextMenu');
    m.style.left = evt.originalEvent.clientX + 'px';
    m.style.top = evt.originalEvent.clientY + 'px';
    m.style.display = 'block';
    m.dataset.path = node.id();
    m.dataset.filename = node.data('label');
}

function debounce(func, wait) {
    let timeout;
    return function(...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), wait);
    };
}
