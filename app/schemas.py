from typing import List, Optional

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
    is_symlink: bool = False
    symlink_target: Optional[str] = None
    bitness: int = 0


class GraphRequest(BaseModel):
    targets: List[str]
    upstream_depth: int = 1
    downstream_depth: int = 1


class GraphResponse(BaseModel):
    files: List[ScannedFile]


class NodeContextResponse(BaseModel):
    needed_by: List[SearchResult]
    symlinks_to: List[SearchResult]
