let cy = null;
let activeTargets = new Map();
let currentGraphData = [];
let loadedDetails = {};
let scanPollInterval = null;
let renderDebounceTimer = null;

document.addEventListener('DOMContentLoaded', () => {
    initPersistence();
    renderTargetList();
    setupSidebars();

    document.addEventListener('click', (e) => {
        const menu = document.getElementById('contextMenu');
        if (menu.style.display === 'block' && !menu.contains(e.target)) {
            menu.style.display = 'none';
        }
    });
});

document.getElementById('scanBtn').addEventListener('click', runScan);
document.getElementById('searchBtn').addEventListener('click', runSearch);
document.getElementById('searchInput').addEventListener('keypress', (e) => { if(e.key === 'Enter') runSearch(); });
document.getElementById('searchInput').addEventListener('input', runSearch);
document.getElementById('clearTargetsBtn').addEventListener('click', clearTargets);
document.getElementById('resetViewBtn').addEventListener('click', () => { if(cy) cy.fit(50); });
document.getElementById('toggleSymlinks').addEventListener('change', () => { if(cy) renderGraph(currentGraphData); });
document.getElementById('toggleMissing').addEventListener('change', () => { if(cy) renderGraph(currentGraphData); });
document.getElementById('upstreamDepth').addEventListener('change', triggerAutoRender);
document.getElementById('downstreamDepth').addEventListener('change', triggerAutoRender);

document.getElementById('ctxAddToTargets').addEventListener('click', () => {
    const menu = document.getElementById('contextMenu');
    const path = menu.dataset.path;
    const filename = menu.dataset.filename;
    if(path && filename) {
        addTarget(path, filename);
        menu.style.display = 'none';
    }
});

function setupSidebars() {
    const leftSidebar = document.getElementById('left-sidebar');
    const rightSidebar = document.getElementById('right-sidebar');
    const leftToggle = document.getElementById('left-toggle');
    const rightToggle = document.getElementById('right-toggle');

    leftToggle.addEventListener('click', () => {
        leftSidebar.classList.toggle('collapsed');
        leftToggle.innerHTML = leftSidebar.classList.contains('collapsed') ? '&raquo;' : '&laquo;';
        setTimeout(() => { if(cy) cy.resize(); }, 350);
    });

    rightToggle.addEventListener('click', () => {
        rightSidebar.classList.toggle('collapsed');
        rightToggle.innerHTML = rightSidebar.classList.contains('collapsed') ? '&laquo;' : '&raquo;';
        setTimeout(() => { if(cy) cy.resize(); }, 350);
    });
}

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
    overlay.style.display = 'flex';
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

                const spanName = document.createElement('span');
                spanName.textContent = item.filename;
                spanName.className = 'search-item-name';
                spanName.title = item.path;

                const addBtn = document.createElement('button');
                addBtn.textContent = '+';
                addBtn.className = 'search-add-btn';
                addBtn.title = "Add to Targets";
                addBtn.onclick = (e) => {
                    e.stopPropagation();
                    addTarget(item.path, item.filename);
                };

                li.appendChild(spanName);
                li.appendChild(addBtn);
                li.onclick = () => showPreviewDetails(item);

                resultList.appendChild(li);
            });
        }
    } catch (e) {
        console.error(e);
    }
}

function showPreviewDetails(item) {
    updateDetailsPanel(item);
}

function addTarget(path, filename) {
    if (!activeTargets.has(path)) {
        activeTargets.set(path, { filename: filename, enabled: true });
        renderTargetList();
        triggerAutoRender();
    }
}

function triggerAutoRender() {
    if (renderDebounceTimer) clearTimeout(renderDebounceTimer);
    renderDebounceTimer = setTimeout(() => {
        fetchAndRenderGraph();
    }, 600);
}

function renderTargetList() {
    const list = document.getElementById('targetList');
    list.innerHTML = '';

    if (activeTargets.size === 0) {
        list.innerHTML = '<div class="empty-state">No targets selected</div>';
        return;
    }

    activeTargets.forEach((val, key) => {
        const div = document.createElement('div');
        div.className = 'target-item' + (val.enabled ? '' : ' disabled');

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = val.enabled;
        cb.onchange = () => {
            val.enabled = cb.checked;
            renderTargetList();
            triggerAutoRender();
        };

        const info = document.createElement('div');
        info.className = 'target-info';
        info.innerHTML = `<div class="target-name" title="${val.filename}">${val.filename}</div><div class="target-path" title="${key}">${key}</div>`;

        const remove = document.createElement('span');
        remove.className = 'remove-target';
        remove.innerHTML = '&times;';
        remove.onclick = () => {
            activeTargets.delete(key);
            renderTargetList();
            triggerAutoRender();
        };

        div.appendChild(cb);
        div.appendChild(info);
        div.appendChild(remove);
        list.appendChild(div);
    });
}

function clearTargets() {
    if (activeTargets.size > 0 && !confirm('Clear all targets?')) return;
    activeTargets.clear();
    renderTargetList();
    if(cy) cy.elements().remove();
    currentGraphData = [];
    document.getElementById('detailsPanel').style.display = 'none';
}

async function fetchAndRenderGraph() {
    const targets = [];
    activeTargets.forEach((val, key) => {
        if (val.enabled) targets.push(key);
    });

    if (targets.length === 0) {
        if(cy) cy.elements().remove();
        return;
    }

    const overlay = document.getElementById('loadingOverlay');
    const overlayText = document.getElementById('loadingText');

    if(overlay) {
        overlay.style.display = 'flex';
        overlayText.textContent = 'Updating Graph...';
    }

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
        console.error("Render error:", e);
    } finally {
        if(overlay) overlay.style.display = 'none';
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

        let color = '#757575';
        let shape = 'ellipse';

        if (f.bitness === 32) color = '#e57373';
        if (f.bitness === 64) color = '#64b5f6';
        if (f.is_symlink) {
            color = '#fff176';
            shape = 'diamond';
        }

        if (activeTargets.has(f.path)) {
            color = '#81c784';
            shape = 'star';
        }

        elements.push({
            data: {
                id: f.path,
                label: f.filename,
                color: color,
                shape: shape,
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

                    if (!loadedPaths.has(dep.resolved_path)) return;

                    const targetFile = loadedDetails[dep.resolved_path];
                    if (targetFile && targetFile.is_symlink && !showSymlinks) return;

                    elements.push({
                        data: {
                            source: f.path,
                            target: dep.resolved_path,
                            color: '#666'
                        }
                    });
                } else if (showMissing) {
                    const missingId = 'missing_' + dep.name;
                    if (!existingIds.has(missingId)) {
                         elements.push({
                            data: {
                                id: missingId,
                                label: dep.name,
                                color: '#424242',
                                type: 'missing'
                            }
                         });
                         existingIds.add(missingId);
                    }
                    elements.push({
                        data: {
                            source: f.path,
                            target: missingId,
                            color: '#4a3b3b'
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
                    'shape': 'data(shape)',
                    'label': 'data(label)',
                    'color': '#fff',
                    'font-size': '14px',
                    'font-weight': 'bold',
                    'text-valign': 'center',
                    'text-halign': 'center',
                    'text-outline-width': 2,
                    'text-outline-color': '#111',
                    'text-background-color': '#1e1e1e',
                    'text-background-opacity': 0.7,
                    'text-background-padding': '4px',
                    'text-background-shape': 'roundrectangle',
                    'width': 40,
                    'height': 40,
                    'border-width': 1,
                    'border-color': 'rgba(255,255,255,0.3)',
                    'z-index': 10
                }
            },
            {
                selector: 'node[type="missing"]',
                style: {
                    'shape': 'hexagon',
                    'background-opacity': 0.4,
                    'border-style': 'dashed',
                    'border-width': 2,
                    'border-color': '#ff5252',
                    'color': '#ff5252',
                    'label': 'data(label)'
                }
            },
            {
                selector: 'edge',
                style: {
                    'width': 2,
                    'line-color': 'data(color)',
                    'target-arrow-color': 'data(color)',
                    'target-arrow-shape': 'triangle',
                    'curve-style': 'bezier',
                    'opacity': 0.6,
                    'arrow-scale': 1.2,
                    'z-index': 1
                }
            },
            {
                selector: ':selected',
                style: {
                    'border-width': 3,
                    'border-color': '#fff',
                    'width': 50,
                    'height': 50,
                    'text-background-color': '#0e639c',
                    'text-background-opacity': 1,
                    'z-index': 100
                }
            }
        ],
        layout: {
            name: 'breadthfirst',
            direction: 'leftward',
            directed: true,
            avoidOverlap: true,
            animate: false,
        }
    });

    cy.on('tap', 'node', function(evt){
        const node = evt.target;
        if (node.data('type') !== 'missing') {
            const f = loadedDetails[node.id()];
            if (f) {
                updateDetailsPanel(f);
            } else {
                updateDetailsPanel({
                    filename: node.data('label'),
                    path: node.id(),
                    bitness: node.data('bitness')
                });
            }
        }
    });

    cy.on('cxttap', 'node', function(evt){
        const node = evt.target;
        if (node.data('type') !== 'missing') {
            const menu = document.getElementById('contextMenu');
            menu.style.top = evt.originalEvent.clientY + 'px';
            menu.style.left = evt.originalEvent.clientX + 'px';
            menu.style.display = 'block';
            menu.dataset.path = node.id();
            menu.dataset.filename = node.data('label');
        }
    });
}

async function updateDetailsPanel(file) {
    document.getElementById('detailsPanel').style.display = 'block';

    const bitness = (file.bitness !== undefined && file.bitness !== null) ? file.bitness : "N/A";
    const type = file.elf_type || (file.is_symlink ? "Symlink" : "N/A");

    document.getElementById('d_filename').textContent = file.filename || "";
    document.getElementById('d_path').textContent = file.path || "";
    document.getElementById('d_type').textContent = type;
    document.getElementById('d_bitness').textContent = bitness;

    const symSection = document.getElementById('symlinkSection');
    if (file.is_symlink && file.symlink_target) {
        symSection.style.display = 'block';
        document.getElementById('d_symlink').textContent = file.symlink_target;
    } else {
        symSection.style.display = 'none';
    }

    const listNeeded = document.getElementById('list_needed');
    const listNeededBy = document.getElementById('list_needed_by');
    const listSymlinksTo = document.getElementById('list_symlinks_to');

    listNeeded.innerHTML = '';
    listNeededBy.innerHTML = '<li style="color:#666; font-style:italic; padding:6px;">Loading...</li>';
    listSymlinksTo.innerHTML = '<li style="color:#666; font-style:italic; padding:6px;">Loading...</li>';

    document.getElementById('count_needed').textContent = '0';
    document.getElementById('count_needed_by').textContent = '...';
    document.getElementById('count_symlinks_to').textContent = '...';

    if (file.resolved_dependencies && file.resolved_dependencies.length > 0) {
        document.getElementById('count_needed').textContent = file.resolved_dependencies.length;
        file.resolved_dependencies.forEach(dep => {
            const li = document.createElement('li');
            const nameSpan = document.createElement('span');
            nameSpan.className = 'detail-list-name';
            nameSpan.textContent = dep.name;

            if (dep.resolved_path) {
                nameSpan.title = dep.resolved_path;
                nameSpan.onclick = () => {
                    if (loadedDetails[dep.resolved_path]) {
                        updateDetailsPanel(loadedDetails[dep.resolved_path]);
                    }
                };
            } else {
                nameSpan.style.color = '#ef5350';
                nameSpan.title = "Unresolved";
            }

            const addBtn = document.createElement('button');
            addBtn.className = 'mini-btn';
            addBtn.textContent = '+';
            addBtn.onclick = () => {
                if(dep.resolved_path) addTarget(dep.resolved_path, dep.name);
            };

            li.appendChild(nameSpan);
            if(dep.resolved_path) li.appendChild(addBtn);
            listNeeded.appendChild(li);
        });
    } else {
        listNeeded.innerHTML = '<li style="color:#666; font-style:italic; padding:6px;">None</li>';
    }

    try {
        const response = await fetch(`/api/node/context?path=${encodeURIComponent(file.path)}`);
        if (!response.ok) throw new Error("Context fetch failed");

        const data = await response.json();
        populateDetailList(listNeededBy, data.needed_by, 'count_needed_by');
        populateDetailList(listSymlinksTo, data.symlinks_to, 'count_symlinks_to');

    } catch (e) {
        console.error(e);
        listNeededBy.innerHTML = '<li style="color:#ef5350; padding:6px;">Error fetching data</li>';
        listSymlinksTo.innerHTML = '<li style="color:#ef5350; padding:6px;">Error fetching data</li>';
    }
}

function populateDetailList(ulElement, items, countId) {
    ulElement.innerHTML = '';
    document.getElementById(countId).textContent = items.length;

    if (items.length === 0) {
        ulElement.innerHTML = '<li style="color:#666; font-style:italic; padding:6px;">None</li>';
        return;
    }

    items.forEach(item => {
        const li = document.createElement('li');
        const nameSpan = document.createElement('span');
        nameSpan.className = 'detail-list-name';
        nameSpan.textContent = item.filename;
        nameSpan.title = item.path;
        nameSpan.onclick = () => {
             if (loadedDetails[item.path]) {
                updateDetailsPanel(loadedDetails[item.path]);
            }
        };

        const addBtn = document.createElement('button');
        addBtn.className = 'mini-btn';
        addBtn.textContent = '+';
        addBtn.onclick = () => addTarget(item.path, item.filename);

        li.appendChild(nameSpan);
        li.appendChild(addBtn);
        ulElement.appendChild(li);
    });
}