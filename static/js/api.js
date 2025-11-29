const API = {
    async scan(roots) {
        const response = await fetch('/api/scan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ roots: roots })
        });
        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || 'Scan failed');
        }
        return response.json();
    },

    async getStatus() {
        const response = await fetch('/api/scan/status');
        return response.json();
    },

    async search(query) {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        if (!response.ok) return [];
        return response.json();
    },

    async searchSymbols(query) {
        const response = await fetch(`/api/symbols/search?q=${encodeURIComponent(query)}`);
        if (!response.ok) return [];
        return response.json();
    },

    async getGraph(targets, upstream, downstream) {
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
        return response.json();
    },

    async getNodeContext(path) {
        const response = await fetch(`/api/node/context?path=${encodeURIComponent(path)}`);
        if (!response.ok) throw new Error("Context fetch failed");
        return response.json();
    },

    async getNodeSymbols(path) {
        const response = await fetch(`/api/node/symbols?path=${encodeURIComponent(path)}`);
        if (!response.ok) throw new Error("Symbol fetch failed");
        return response.json();
    },

    async getEdgeReasons(source, target) {
        const response = await fetch(`/api/edge/reasons?source=${encodeURIComponent(source)}&target=${encodeURIComponent(target)}`);
        if (!response.ok) throw new Error("Edge reason fetch failed");
        return response.json();
    }
};
