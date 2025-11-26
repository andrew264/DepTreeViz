import os
import re

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .core.resolver import resolve_graph
from .core.scanner import scan_directories
from .schemas import ScanRequest, ScanResponse

app = FastAPI(title="Binary Dependency Visualizer")

app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"], )


@app.post("/api/scan", response_model=ScanResponse)
async def scan_endpoint(payload: ScanRequest):
    for root in payload.roots:
        if not os.path.exists(root):
            raise HTTPException(status_code=400, detail=f"Directory not found: {root}")

    scanned_files = scan_directories(payload.roots)
    resolved_files = resolve_graph(scanned_files)

    final_files = resolved_files

    if payload.whitelist or payload.blacklist:
        w_regex = re.compile(payload.whitelist) if payload.whitelist else None
        b_regex = re.compile(payload.blacklist) if payload.blacklist else None

        file_map = {f.path: f for f in resolved_files}

        keep_paths = set()
        stack = []

        for f in resolved_files:
            match = True
            if w_regex and not w_regex.search(f.filename):
                match = False
            if b_regex and b_regex.search(f.filename):
                match = False

            if match:
                stack.append(f.path)

        processed = set()
        while stack:
            curr_path = stack.pop()
            if curr_path in processed:
                continue
            processed.add(curr_path)
            keep_paths.add(curr_path)

            if curr_path in file_map:
                curr_file = file_map[curr_path]
                for dep in curr_file.resolved_dependencies:
                    if dep.resolved_path and dep.resolved_path not in processed:
                        stack.append(dep.resolved_path)

        final_files = [f for f in resolved_files if f.path in keep_paths]

    resolved_count = sum(1 for f in final_files if f.resolved_dependencies)

    return ScanResponse(files=final_files, total_scanned=len(final_files), resolved_count=resolved_count)


if not os.path.exists("static"):
    os.makedirs("static")

app.mount("/", StaticFiles(directory="static", html=True), name="static")
