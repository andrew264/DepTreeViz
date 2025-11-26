let cy = null;
let rawData = {};
let allFiles = [];

const FORM_CONFIG = [
    { id: 'rootsInput', storageKey: 'viz_roots', type: 'text' },
    { id: 'whitelistInput', storageKey: 'viz_whitelist', type: 'text' },
    { id: 'blacklistInput', storageKey: 'viz_blacklist', type: 'text' },
    { id: 'toggleSymlinks', storageKey: 'viz_symlinks', type: 'checkbox' }
];

function initFormPersistence() {
    FORM_CONFIG.forEach(field => {
        const element = document.getElementById(field.id);
        if (!element) return;

        const savedValue = localStorage.getItem(field.storageKey);

        if (savedValue !== null) {
            if (field.type === 'checkbox') {
                element.checked = savedValue === 'true';
            } else {
                element.value = savedValue;
            }
        }

        const eventType = field.type === 'checkbox' ? 'change' : 'input';

        element.addEventListener(eventType, () => {
            const valueToSave = field.type === 'checkbox' ? element.checked : element.value;
            localStorage.setItem(field.storageKey, valueToSave);
        });
    });
}

document.addEventListener('DOMContentLoaded', () => {
    initFormPersistence();
});

document.getElementById('scanBtn').addEventListener('click', runScan);
document.getElementById('searchBtn').addEventListener('click', runSearch);
document.getElementById('searchInput').addEventListener('keypress', (e) => { if(e.key === 'Enter') runSearch(); });
document.getElementById('resetViewBtn').addEventListener('click', () => { if(cy) cy.fit(); });
document.getElementById('toggleSymlinks').addEventListener('change', () => { renderGraph(allFiles); });

async function runScan() {
    const roots = document.getElementById('rootsInput').value.split('\n').filter(l => l.trim() !== '');
    const whitelist = document.getElementById('whitelistInput').value;
    const blacklist = document.getElementById('blacklistInput').value;
    const btn = document.getElementById('scanBtn');
    const overlay = document.getElementById('loadingOverlay');

    if (roots.length === 0) {
        alert("Please enter at least one root directory");
        return;
    }

    btn.disabled = true;
    overlay.style.display = 'block';

    try {
        const response = await fetch('/api/scan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                roots: roots,
                whitelist: whitelist || null,
                blacklist: blacklist || null
            })
        });

        if (!response.ok) throw new Error('Scan failed');

        const data = await response.json();
        allFiles = data.files;
        rawData = processDataForLookup(data.files);
        renderGraph(allFiles);
    } catch (e) {
        alert(e.message);
    } finally {
        btn.disabled = false;
        overlay.style.display = 'none';
    }
}

function processDataForLookup(files) {
    const lookup = {};
    files.forEach(f => {
        lookup[f.path] = f;
    });
    return lookup;
}

function renderGraph(files) {
    const showSymlinks = document.getElementById('toggleSymlinks').checked;
    const elements = [];

    files.forEach(f => {
        if (f.is_symlink && !showSymlinks) return;

        let color = '#888';
        if (f.bitness === 32) color = '#ff6b6b';
        if (f.bitness === 64) color = '#4dabf7';
        if (f.is_symlink) color = '#fcc419';

        elements.push({
            data: {
                id: f.path,
                label: f.filename,
                color: color,
                type: f.is_symlink ? 'symlink' : 'file',
                bitness: f.bitness
            }
        });
    });

    files.forEach(f => {
        if (f.is_symlink && !showSymlinks) return;

        if (f.is_elf) {
            f.resolved_dependencies.forEach(dep => {
                if (dep.status === 'RESOLVED' && dep.resolved_path) {

                    const targetIsSymlink = rawData[dep.resolved_path]?.is_symlink;
                    if (targetIsSymlink && !showSymlinks) return;

                    elements.push({
                        data: {
                            source: f.path,
                            target: dep.resolved_path,
                            color: '#555'
                        }
                    });
                } else {
                    const missingId = 'missing_' + dep.name;
                    if (!elements.find(e => e.data.id === missingId)) {
                         elements.push({
                            data: {
                                id: missingId,
                                label: dep.name + ' (?)',
                                color: '#333',
                                type: 'missing'
                            }
                         });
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
                    'text-valign': 'center',
                    'text-halign': 'center',
                    'width': 30,
                    'height': 30,
                    'border-width': 0,
                    'border-color': '#fff'
                }
            },
            {
                selector: ':selected',
                style: {
                    'border-width': 4,
                    'border-color': '#fff',
                    'width': 40,
                    'height': 40,
                    'font-size': '14px',
                    'z-index': 999
                }
            },
            {
                selector: '.dimmed',
                style: {
                    'opacity': 0.1,
                    'label': ''
                }
            },
            {
                selector: '.highlighted',
                style: {
                    'opacity': 1,
                    'z-index': 999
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
                selector: 'edge.highlighted',
                style: {
                    'opacity': 1,
                    'width': 3,
                    'line-color': '#fff',
                    'target-arrow-color': '#fff'
                }
            }
        ],
        layout: {
            name: 'concentric',
            minNodeSpacing: 30,
            avoidOverlap: true,
            animate: false
        }
    });

    cy.on('tap', 'node', function(evt){
        const node = evt.target;
        highlightNeighborhood(node);
        if (node.data('type') !== 'missing') {
            showDetails(node.id());
        }
    });

    cy.on('tap', function(evt){
        if(evt.target === cy){
            clearHighlight();
            document.getElementById('detailsPanel').style.display = 'none';
        }
    });
}

function highlightNeighborhood(node) {
    cy.elements().removeClass('dimmed highlighted');

    const neighborhood = node.neighborhood().add(node);

    cy.elements().addClass('dimmed');
    neighborhood.removeClass('dimmed').addClass('highlighted');
}

function clearHighlight() {
    cy.elements().removeClass('dimmed highlighted');
}

function runSearch() {
    const query = document.getElementById('searchInput').value.toLowerCase();
    const resultList = document.getElementById('searchResults');
    resultList.innerHTML = '';
    resultList.style.display = 'none';

    if (!query) return;

    const targets = cy.nodes().filter(n => n.data('label') && n.data('label').toLowerCase().includes(query));

    if (targets.length > 0) {
        resultList.style.display = 'block';
        targets.forEach(node => {
            const li = document.createElement('li');
            li.textContent = node.data('label');
            li.title = node.id();
            li.onclick = () => {
                cy.animate({
                    fit: { eles: node, padding: 50 },
                    duration: 500
                });
                node.select();
                highlightNeighborhood(node);
                showDetails(node.id());
            };
            resultList.appendChild(li);
        });
    } else {
        resultList.style.display = 'block';
        const li = document.createElement('li');
        li.textContent = "No results found";
        li.style.color = "#aaa";
        li.style.cursor = "default";
        resultList.appendChild(li);
    }
}

function showDetails(path) {
    const file = rawData[path];
    if (!file) return;

    const panel = document.getElementById('detailsPanel');
    panel.style.display = 'block';

    document.getElementById('d_filename').textContent = file.filename;
    document.getElementById('d_path').textContent = file.path;
    document.getElementById('d_type').textContent = file.is_symlink ? "Symlink" : (file.elf_type || "N/A");
    document.getElementById('d_bitness').textContent = file.bitness || "N/A";

    const symSection = document.getElementById('symlinkSection');
    const symVal = document.getElementById('d_symlink');

    if (file.is_symlink && file.symlink_target) {
        symSection.style.display = 'block';
        symVal.textContent = file.symlink_target;
    } else {
        symSection.style.display = 'none';
    }

    const depList = document.getElementById('d_deps_list');
    depList.innerHTML = '';
    const deps = file.resolved_dependencies || [];
    document.getElementById('d_dep_count').textContent = deps.length;

    deps.forEach(d => {
        const li = document.createElement('li');
        li.textContent = d.name;
        if (d.status === 'RESOLVED') {
            li.classList.add('resolved');
            li.title = d.resolved_path;

            li.onclick = () => {
                const targetNode = cy.$id(d.resolved_path);
                if (targetNode.length > 0) {
                    targetNode.select();
                    highlightNeighborhood(targetNode);
                    showDetails(d.resolved_path);
                } else {
                    alert("Node is hidden (enable Symlinks?) or missing.");
                }
            };
        } else {
            li.classList.add('unresolved');
            li.textContent += ' (Missing)';
        }
        depList.appendChild(li);
    });

    const revList = document.getElementById('d_rev_list');
    revList.innerHTML = '';

    const incomeEdges = cy.$id(path).incomers('edge');
    document.getElementById('d_rev_count').textContent = incomeEdges.length;

    incomeEdges.forEach(edge => {
        const sourceNode = edge.source();
        const li = document.createElement('li');
        li.textContent = sourceNode.data('label');
        li.onclick = () => {
            sourceNode.select();
            highlightNeighborhood(sourceNode);
            showDetails(sourceNode.id());
        };
        revList.appendChild(li);
    });
}