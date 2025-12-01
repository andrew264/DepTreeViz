import os
from typing import List

from fastapi import BackgroundTasks, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .core.db import get_dependency_reasons, get_file_symbols, get_incoming_symlinks, get_reverse_dependencies, get_subgraph, search_files, search_symbols
from .core.resolver import resolve_graph
from .core.scanner import scan_directories
from .core.state import scan_state
from .schemas import (EdgeReasonResponse, FileSymbolsResponse, GraphRequest, GraphResponse, NodeContextResponse, ScanRequest, ScanResponse, SearchResult, SymbolSearchResult)

app = FastAPI(title="Binary Dependency Visualizer")

app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"], )


def background_scan_task(roots: List[str]):
    try:
        scan_directories(roots)
        resolve_graph()
    except Exception as e:
        print(f"Scan failed: {e}")
        scan_state.finish()


@app.post("/api/scan", response_model=ScanResponse)
async def scan_endpoint(payload: ScanRequest, background_tasks: BackgroundTasks):
    current = scan_state.get_status()
    if current["status"] != "IDLE":
        raise HTTPException(status_code=400, detail="A scan is already in progress.")

    for root in payload.roots:
        if not os.path.exists(root):
            raise HTTPException(status_code=400, detail=f"Directory not found: {root}")

    background_tasks.add_task(background_scan_task, payload.roots)

    return ScanResponse(status="started", message="Scan started in background.")


@app.get("/api/scan/status")
async def scan_status_endpoint():
    return scan_state.get_status()


@app.get("/api/search", response_model=List[SearchResult])
async def search_endpoint(q: str = Query(..., min_length=2)):
    results = search_files(q)
    return [SearchResult(**r) for r in results]


@app.get("/api/symbols/search", response_model=List[SymbolSearchResult])
async def symbol_search_endpoint(q: str = Query(..., min_length=2)):
    results = search_symbols(q)
    return [SymbolSearchResult(**r) for r in results]


@app.post("/api/graph", response_model=GraphResponse)
async def graph_endpoint(payload: GraphRequest):
    if not payload.targets:
        return GraphResponse(files=[])

    files = get_subgraph(payload.targets, payload.upstream_depth, payload.downstream_depth)
    return GraphResponse(files=files)


@app.get("/api/node/context", response_model=NodeContextResponse)
async def node_context_endpoint(path: str = Query(...)):
    needed_by = get_reverse_dependencies(path)
    symlinks_to = get_incoming_symlinks(path)
    return NodeContextResponse(needed_by=[SearchResult(**x) for x in needed_by], symlinks_to=[SearchResult(**x) for x in symlinks_to])


@app.get("/api/node/symbols", response_model=FileSymbolsResponse)
async def node_symbols_endpoint(path: str = Query(...)):
    return get_file_symbols(path)


@app.get("/api/edge/reasons", response_model=EdgeReasonResponse)
async def edge_reasons_endpoint(source: str = Query(...), target: str = Query(...)):
    reasons = get_dependency_reasons(source, target)
    return EdgeReasonResponse(source=source, target=target, symbols=reasons)


if not os.path.exists("static"):
    os.makedirs("static")

app.mount("/", StaticFiles(directory="static", html=True), name="static")
