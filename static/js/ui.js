const UI = {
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
            list.appendChild(li);
        });
    },

    async updateDetailsPanel(file, loadedDetails, onAddTarget) {
        document.getElementById('detailsPanel').style.display = 'flex';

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

        try {
            const ctx = await API.getNodeContext(file.path);
            renderList('list_needed_by', ctx.needed_by, 'count_needed_by');
            renderList('list_symlinks_to', ctx.symlinks_to, 'count_symlinks_to');
        } catch (e) {
            console.error(e);
        }
    }
};