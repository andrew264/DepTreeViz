const UI = {
    currentSymbolList: [],

    init() {
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

                btn.classList.add('active');
                const targetId = btn.dataset.tab;
                document.getElementById(targetId).classList.add('active');
            });
        });

        document.getElementById('symbolFilter').addEventListener('input', (e) => {
            const val = e.target.value.toLowerCase();
            const filtered = UI.currentSymbolList.filter(s => s.name.toLowerCase().includes(val));
            UI.renderSymbolList(filtered);
        });
    },

    renderTargets(targetsMap, onRemove, onToggle) {
        const list = document.getElementById('targetList');
        list.innerHTML = '';

        if (targetsMap.size === 0) {
            list.innerHTML = '<div style="padding:20px; text-align:center; color:#666;">No targets</div>';
            return;
        }

        targetsMap.forEach((val, key) => {
            const item = document.createElement('div');
            item.className = 'target-item';

            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.checked = val.enabled;
            cb.onchange = () => onToggle(key, cb.checked);

            const info = document.createElement('div');
            info.className = 'target-info';

            const head = document.createElement('div');
            head.className = 'target-head';

            const name = document.createElement('div');
            name.className = 'target-name';
            name.textContent = val.filename;
            name.title = val.filename;

            const badges = document.createElement('div');
            badges.className = 'target-badges';

            if (val.bitness) {
                const b = document.createElement('span');
                b.className = `chip bitness-${val.bitness}`;
                b.textContent = val.bitness === 32 ? '32' : '64';
                badges.appendChild(b);
            }
            if (val.is_symlink) {
                const s = document.createElement('span');
                s.className = 'chip symlink';
                s.textContent = 'LNK';
                badges.appendChild(s);
            }

            head.appendChild(name);
            head.appendChild(badges);

            const path = document.createElement('div');
            path.className = 'target-path';
            path.textContent = key;
            path.title = key;

            info.appendChild(head);
            info.appendChild(path);

            const del = document.createElement('span');
            del.className = 'remove-target';
            del.innerHTML = '&times;';
            del.onclick = () => onRemove(key);

            item.appendChild(cb);
            item.appendChild(info);
            item.appendChild(del);
            list.appendChild(item);
        });
    },

    renderSearchResults(results, onSelect, activeTargets) {
        const list = document.getElementById('searchResults');
        list.innerHTML = '';

        if (!results || results.length === 0) {
            list.style.display = 'none';
            return;
        }

        list.style.display = 'block';
        results.forEach(item => {
            const li = document.createElement('li');
            li.className = 'search-item';

            const top = document.createElement('div');
            top.className = 'search-row-top';

            if (item.symbol) {
                const symName = document.createElement('div');
                symName.innerHTML = `<span class="symbol-type st-${item.type.toLowerCase()}">${item.type}</span> <strong>${item.symbol}</strong>`;
                symName.style.fontSize = '12px';
                symName.style.flex = '1';

                const fName = document.createElement('span');
                fName.textContent = item.file.filename;
                fName.style.color = '#888';
                fName.style.fontSize = '11px';
                fName.style.marginLeft = '10px';

                top.appendChild(symName);
                top.appendChild(fName);

                const path = document.createElement('div');
                path.className = 'search-row-path';
                path.textContent = item.file.path;
                li.appendChild(top);
                li.appendChild(path);

                li.onclick = () => onSelect(item.file);
            } else {
                const name = document.createElement('div');
                name.className = 'search-filename';
                name.textContent = item.filename;
                if (activeTargets.has(item.path)) name.style.color = '#61bd6d';

                const chips = document.createElement('div');
                if (item.bitness) {
                    const b = document.createElement('span');
                    b.className = `chip bitness-${item.bitness}`;
                    b.textContent = item.bitness;
                    b.style.marginRight = '4px';
                    chips.appendChild(b);
                }
                if (item.is_symlink) {
                    const s = document.createElement('span');
                    s.className = 'chip symlink';
                    s.textContent = 'SYM';
                    chips.appendChild(s);
                }

                top.appendChild(name);
                top.appendChild(chips);

                const path = document.createElement('div');
                path.className = 'search-row-path';
                path.textContent = item.path;

                li.appendChild(top);
                li.appendChild(path);
                li.onclick = () => onSelect(item);
            }

            list.appendChild(li);
        });
    },

    renderSymbolList(symbols) {
        const ul = document.getElementById('list_symbols');
        ul.innerHTML = '';

        if (!symbols || symbols.length === 0) {
            ul.innerHTML = '<li style="color:#666; font-style:italic;">No symbols found</li>';
            return;
        }

        symbols.forEach(s => {
            const li = document.createElement('li');
            li.style.justifyContent = 'flex-start';

            const badge = document.createElement('span');
            badge.className = `symbol-type st-${s.type.toLowerCase()}`;
            badge.textContent = s.type === 'IMPORT' ? 'IMP' : 'EXP';

            const name = document.createElement('span');
            name.textContent = s.name;
            name.style.fontFamily = 'monospace';
            name.style.fontSize = '11px';
            name.title = s.name;

            li.appendChild(badge);
            li.appendChild(name);
            ul.appendChild(li);
        });
    },

    async updateDetailsPanel(file, loadedDetails, onAddTarget) {
        document.getElementById('detailsPanel').style.display = 'flex';
        document.getElementById('panelTitle').textContent = "Details";

        ['tab-general', 'tab-symbols', 'tab-edge'].forEach(id => {
             document.getElementById(id).style.display = '';
        });

        const genBtn = document.querySelector('[data-tab="tab-general"]');
        if (genBtn) genBtn.click();

        document.getElementById('tab-edge').classList.remove('active');

        document.getElementById('d_filename').textContent = file.filename;
        document.getElementById('d_path').textContent = file.path;
        document.getElementById('d_type').textContent = file.elf_type || (file.is_symlink ? "Symlink" : "File");

        if (file.is_symlink && file.symlink_target) {
            document.getElementById('symlinkSection').style.display = 'block';
            document.getElementById('d_symlink').textContent = file.symlink_target;
        } else {
            document.getElementById('symlinkSection').style.display = 'none';
        }

        const renderList = (id, items, countId) => {
            const ul = document.getElementById(id);
            ul.innerHTML = '';
            document.getElementById(countId).textContent = items.length;

            if(items.length === 0) {
                ul.innerHTML = '<li style="color:#666;font-style:italic;padding:4px;">None</li>';
                return;
            }

            items.forEach(i => {
                const li = document.createElement('li');
                const name = document.createElement('span');
                name.className = 'detail-list-name';
                name.textContent = i.name || i.filename;
                name.title = i.resolved_path || i.path;

                if (i.resolved_path) {
                    name.onclick = () => {
                        if(loadedDetails[i.resolved_path]) UI.updateDetailsPanel(loadedDetails[i.resolved_path], loadedDetails, onAddTarget);
                    };
                } else if (i.path) {
                     name.onclick = () => {
                        onAddTarget(i.path, i.filename);
                     };
                } else {
                    name.style.color = '#ef5350';
                }

                const btn = document.createElement('button');
                btn.className = 'mini-btn';
                btn.textContent = '+';
                const p = i.resolved_path || i.path;
                const n = i.name || i.filename;
                if(p) {
                    btn.onclick = () => onAddTarget(p, n);
                } else {
                    btn.disabled = true;
                }

                li.appendChild(name);
                li.appendChild(btn);
                ul.appendChild(li);
            });
        };

        renderList('list_needed', file.resolved_dependencies || [], 'count_needed');

        document.getElementById('list_needed_by').innerHTML = '<li style="color:#666;">Loading...</li>';
        document.getElementById('list_symlinks_to').innerHTML = '<li style="color:#666;">Loading...</li>';
        document.getElementById('list_symbols').innerHTML = '<li style="color:#666;">Loading...</li>';

        try {
            const ctx = await API.getNodeContext(file.path);
            renderList('list_needed_by', ctx.needed_by, 'count_needed_by');
            renderList('list_symlinks_to', ctx.symlinks_to, 'count_symlinks_to');

            const symbols = await API.getNodeSymbols(file.path);
            UI.currentSymbolList = symbols;
            UI.renderSymbolList(symbols);
        } catch (e) {
            console.error(e);
        }
    },

    async showEdgeDetails(source, target) {
        document.getElementById('detailsPanel').style.display = 'flex';
        document.getElementById('panelTitle').textContent = "Connection Analysis";

        ['tab-general', 'tab-symbols', 'tab-edge'].forEach(id => {
             document.getElementById(id).style.display = '';
        });

        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));

        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

        const edgeContent = document.getElementById('tab-edge');
        edgeContent.classList.add('active');

        document.getElementById('edge_source').textContent = source.split('/').pop();
        document.getElementById('edge_target').textContent = target.split('/').pop();

        const ul = document.getElementById('list_edge_reasons');
        ul.innerHTML = '<li style="color:#666;">Loading analysis...</li>';

        try {
            const data = await API.getEdgeReasons(source, target);
            ul.innerHTML = '';

            if (data.symbols.length === 0) {
                 ul.innerHTML = '<li style="color:#aaa;">No specific symbol bindings found (possibly purely purely by name or untracked symbols).</li>';
                 return;
            }

            data.symbols.forEach(sym => {
                const li = document.createElement('li');
                li.textContent = sym;
                li.style.fontFamily = 'monospace';
                li.style.color = '#81c784';
                ul.appendChild(li);
            });
        } catch(e) {
             ul.innerHTML = `<li style="color:var(--danger);">Error: ${e.message}</li>`;
        }
    }
};