from typing import List

from pydantic import BaseModel

from .core.models import ScannedFile


class ScanRequest(BaseModel):
    roots: List[str]


class ScanResponse(BaseModel):
    status: str
    message: str


class SearchResult(BaseModel):
    path: str
    filename: str


class GraphRequest(BaseModel):
    targets: List[str]
    upstream_depth: int = 1
    downstream_depth: int = 1


class GraphResponse(BaseModel):
    files: List[ScannedFile]


class NodeContextResponse(BaseModel):
    needed_by: List[SearchResult]
    symlinks_to: List[SearchResult]
