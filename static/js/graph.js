let cy = null;

function renderGraph(files, containerId, activeTargets, loadedDetails, onNodeTap, onNodeContext) {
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
            color = '#61bd6d';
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
                            color: '#555'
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
                            color: '#3a2b2b'
                        }
                    });
                }
            });
        }
    });

    if (cy) cy.destroy();

    cy = cytoscape({
        container: document.getElementById(containerId),
        elements: elements,
        style: [
            {
                selector: 'node',
                style: {
                    'background-color': 'data(color)',
                    'shape': 'data(shape)',
                    'label': 'data(label)',
                    'color': '#fff',
                    'font-size': '10px',
                    'font-weight': 'normal',
                    'text-valign': 'center',
                    'text-halign': 'center',
                    'width': 20,
                    'height': 20,
                    'text-outline-width': 1,
                    'text-outline-color': '#111'
                }
            },
            {
                selector: 'node[type="missing"]',
                style: {
                    'shape': 'hexagon',
                    'background-opacity': 0.4,
                    'border-style': 'dashed',
                    'border-width': 1,
                    'border-color': '#ff5252',
                    'color': '#ff5252',
                    'width': 15,
                    'height': 15,
                    'font-size': '8px'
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
                    'opacity': 0.7,
                    'arrow-scale': 0.8
                }
            },
            {
                selector: 'edge:active',
                style: {
                    'width': 4,
                    'line-color': '#fff',
                    'target-arrow-color': '#fff',
                    'opacity': 1
                }
            },
            {
                selector: ':selected',
                style: {
                    'border-width': 2,
                    'border-color': '#fff',
                    'width': 25,
                    'height': 25
                }
            }
        ],
        layout: {
            name: 'breadthfirst',
            direction: 'leftward',
            directed: true,
            avoidOverlap: true,
            animate: false,
            spacingFactor: 1.2
        }
    });

    cy.on('tap', 'node', onNodeTap);
    cy.on('cxttap', 'node', onNodeContext);

    return cy;
}

function resizeGraph() {
    if(cy) cy.resize();
}

function fitGraph() {
    if(cy) cy.fit(50);
}
