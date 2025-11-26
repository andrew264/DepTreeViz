let cy = null;
let activeTargets = new Map();
let currentGraphData = [];
let loadedDetails = {};
let scanPollInterval = null;

document.addEventListener('DOMContentLoaded', () => {
    initPersistence();
    renderTargetList();
});

document.getElementById('scanBtn').addEventListener('click', runScan);
document.getElementById('searchBtn').addEventListener('click', runSearch);
document.getElementById('searchInput').addEventListener('keypress', (e) => { if(e.key === 'Enter') runSearch(); });
document.getElementById('addToTargetsBtn').addEventListener('click', addCurrentDetailToTargets);
document.getElementById('renderBtn').addEventListener('click', fetchAndRenderGraph);
document.getElementById('clearTargetsBtn').addEventListener('click', clearTargets);
document.getElementById('resetViewBtn').addEventListener('click', () => { if(cy) cy.fit(); });
document.getElementById('toggleSymlinks').addEventListener('change', () => { if(cy) renderGraph(currentGraphData); });
document.getElementById('toggleMissing').addEventListener('change', () => { if(cy) renderGraph(currentGraphData); });

function initPersistence() {
    const savedRoots = localStorage.getItem('viz_roots');
    if (savedRoots) document.getElementById('rootsInput').value = savedRoots;
}

async function runScan() {
    const roots = document.getElementById('rootsInput').value.split('\n').filter(l => l.trim() !== '');
    const btn = document.getElementById('scanBtn');
    const overlay = document.getElementById('loadingOverlay');
    const overlayText = document.getElementById('loadingText');

    if (roots.length === 0) {
        alert("Please enter at least one root directory");
        return;
    }

    localStorage.setItem('viz_roots', document.getElementById('rootsInput').value);

    btn.disabled = true;
    overlay.style.display = 'block';
    overlayText.textContent = 'Initiating scan...';

    try {
        const response = await fetch('/api/scan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ roots: roots })
        });

        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || 'Scan failed to start');
        }

        startPolling();

    } catch (e) {
        alert(e.message);
        btn.disabled = false;
        overlay.style.display = 'none';
    }
}

function startPolling() {
    if (scanPollInterval) clearInterval(scanPollInterval);

    scanPollInterval = setInterval(async () => {
        try {
            const response = await fetch('/api/scan/status');
            const status = await response.json();

            const overlayText = document.getElementById('loadingText');

            if (status.status === 'IDLE') {
                clearInterval(scanPollInterval);
                document.getElementById('loadingOverlay').style.display = 'none';
                document.getElementById('scanBtn').disabled = false;
                alert("Scan Complete!");
            } else {
                let msg = status.message;
                if (status.total > 0) {
                    const pct = Math.round((status.processed / status.total) * 100);
                    msg += ` (${pct}%)`;
                }
                overlayText.textContent = msg;
            }
        } catch (e) {
            console.error("Polling error", e);
        }
    }, 1000);
}

async function runSearch() {
    const query = document.getElementById('searchInput').value;
    const resultList = document.getElementById('searchResults');
    resultList.innerHTML = '';
    resultList.style.display = 'none';

    if (query.length < 2) return;

    try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        if (!response.ok) return;

        const results = await response.json();

        if (results.length > 0) {
            resultList.style.display = 'block';
            results.forEach(item => {
                const li = document.createElement('li');
                li.textContent = item.filename;
                li.title = item.path;
                li.onclick = () => {
                    showPreviewDetails(item);
                };
                resultList.appendChild(li);
            });
        }
    } catch (e) {
        console.error(e);
    }
}

function showPreviewDetails(item) {
    document.getElementById('detailsPanel').style.display = 'block';
    document.getElementById('d_filename').textContent = item.filename;
    document.getElementById('d_path').textContent = item.path;
    document.getElementById('d_type').textContent = "";
    document.getElementById('d_bitness').textContent = "";
    document.getElementById('symlinkSection').style.display = 'none';

    document.getElementById('addToTargetsBtn').dataset.path = item.path;
    document.getElementById('addToTargetsBtn').dataset.filename = item.filename;
}

function addCurrentDetailToTargets() {
    const btn = document.getElementById('addToTargetsBtn');
    const path = btn.dataset.path;
    const filename = btn.dataset.filename;

    if (!path) return;

    if (!activeTargets.has(path)) {
        activeTargets.set(path, { filename: filename, enabled: true });
        renderTargetList();
    }
}

function renderTargetList() {
    const list = document.getElementById('targetList');
    list.innerHTML = '';

    activeTargets.forEach((val, key) => {
        const div = document.createElement('div');
        div.className = 'target-item' + (val.enabled ? '' : ' disabled');

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = val.enabled;
        cb.onchange = () => {
            val.enabled = cb.checked;
            renderTargetList();
        };

        const info = document.createElement('div');
        info.className = 'target-info';
        info.innerHTML = `<div class="target-name" title="${val.filename}">${val.filename}</div><div class="target-path" title="${key}">${key}</div>`;

        const remove = document.createElement('span');
        remove.className = 'remove-target';
        remove.textContent = '×';
        remove.onclick = () => {
            activeTargets.delete(key);
            renderTargetList();
        };

        div.appendChild(cb);
        div.appendChild(info);
        div.appendChild(remove);
        list.appendChild(div);
    });
}

function clearTargets() {
    activeTargets.clear();
    renderTargetList();
}

async function fetchAndRenderGraph() {
    const targets = [];
    activeTargets.forEach((val, key) => {
        if (val.enabled) targets.push(key);
    });

    if (targets.length === 0) {
        alert("No enabled targets selected.");
        return;
    }

    const overlay = document.getElementById('loadingOverlay');
    const overlayText = document.getElementById('loadingText');

    overlay.style.display = 'block';
    overlayText.textContent = 'Fetching Subgraph...';

    const upstream = parseInt(document.getElementById('upstreamDepth').value) || 1;
    const downstream = parseInt(document.getElementById('downstreamDepth').value) || 1;

    try {
        const response = await fetch('/api/graph', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                targets: targets,
                upstream_depth: upstream,
                downstream_depth: downstream
            })
        });

        if (!response.ok) throw new Error("Graph fetch failed");

        const data = await response.json();
        currentGraphData = data.files;

        loadedDetails = {};
        currentGraphData.forEach(f => loadedDetails[f.path] = f);

        renderGraph(currentGraphData);

    } catch (e) {
        alert(e.message);
    } finally {
        overlay.style.display = 'none';
    }
}

function renderGraph(files) {
    const showSymlinks = document.getElementById('toggleSymlinks').checked;
    const showMissing = document.getElementById('toggleMissing').checked;
    const elements = [];
    const existingIds = new Set();
    const loadedPaths = new Set(files.map(f => f.path));

    files.forEach(f => {
        if (f.is_symlink && !showSymlinks) return;

        let color = '#888';
        if (f.bitness === 32) color = '#ff6b6b';
        if (f.bitness === 64) color = '#4dabf7';
        if (f.is_symlink) color = '#fcc419';

        if (activeTargets.has(f.path)) {
            color = '#69db7c';
        }

        elements.push({
            data: {
                id: f.path,
                label: f.filename,
                color: color,
                type: f.is_symlink ? 'symlink' : 'file',
                bitness: f.bitness
            }
        });
        existingIds.add(f.path);
    });

    files.forEach(f => {
        if (f.is_symlink && !showSymlinks) return;

        if (f.is_elf) {
            f.resolved_dependencies.forEach(dep => {
                if (dep.status === 'RESOLVED' && dep.resolved_path) {

                    if (!loadedPaths.has(dep.resolved_path)) {
                        return;
                    }

                    const targetFile = loadedDetails[dep.resolved_path];
                    if (targetFile && targetFile.is_symlink && !showSymlinks) return;

                    elements.push({
                        data: {
                            source: f.path,
                            target: dep.resolved_path,
                            color: '#555'
                        }
                    });
                } else if (showMissing) {
                    const missingId = 'missing_' + dep.name;
                    if (!existingIds.has(missingId)) {
                         elements.push({
                            data: {
                                id: missingId,
                                label: dep.name + ' (?)',
                                color: '#333',
                                type: 'missing'
                            }
                         });
                         existingIds.add(missingId);
                    }
                    elements.push({
                        data: {
                            source: f.path,
                            target: missingId,
                            color: '#442222'
                        }
                    });
                }
            });
        }
    });

    if (cy) cy.destroy();

    cy = cytoscape({
        container: document.getElementById('cy'),
        elements: elements,
        style: [
            {
                selector: 'node',
                style: {
                    'background-color': 'data(color)',
                    'label': 'data(label)',
                    'color': '#fff',
                    'font-size': '10px',
                    'min-zoomed-font-size': 8,
                    'text-valign': 'center',
                    'text-halign': 'center',
                    'width': 30,
                    'height': 30
                }
            },
            {
                selector: 'node[type="missing"]',
                style: {
                    'shape': 'hexagon',
                    'background-opacity': 0.5,
                    'border-width': 1,
                    'border-color': '#ff4444'
                }
            },
            {
                selector: 'edge',
                style: {
                    'width': 1,
                    'line-color': 'data(color)',
                    'target-arrow-color': 'data(color)',
                    'target-arrow-shape': 'triangle',
                    'curve-style': 'bezier',
                    'opacity': 0.5
                }
            },
            {
                selector: ':selected',
                style: {
                    'border-width': 2,
                    'border-color': '#fff',
                    'width': 40,
                    'height': 40
                }
            }
        ],
        layout: {
            name: 'cose',
            animate: false
        }
    });

    cy.on('tap', 'node', function(evt){
        const node = evt.target;
        if (node.data('type') !== 'missing') {
            const f = loadedDetails[node.id()];
            if (f) updateDetailsPanel(f);
        }
    });
}

function updateDetailsPanel(file) {
    document.getElementById('detailsPanel').style.display = 'block';
    document.getElementById('d_filename').textContent = file.filename;
    document.getElementById('d_path').textContent = file.path;
    document.getElementById('d_type').textContent = file.is_symlink ? "Symlink" : (file.elf_type || "N/A");
    document.getElementById('d_bitness').textContent = file.bitness || "N/A";

    const symSection = document.getElementById('symlinkSection');
    if (file.is_symlink && file.symlink_target) {
        symSection.style.display = 'block';
        document.getElementById('d_symlink').textContent = file.symlink_target;
    } else {
        symSection.style.display = 'none';
    }

    document.getElementById('addToTargetsBtn').dataset.path = file.path;
    document.getElementById('addToTargetsBtn').dataset.filename = file.filename;
}
