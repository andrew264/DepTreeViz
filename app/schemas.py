from typing import List, Optional

from pydantic import BaseModel

from .core.models import ScannedFile


class ScanRequest(BaseModel):
    roots: List[str]
    whitelist: Optional[str] = None
    blacklist: Optional[str] = None


class ScanResponse(BaseModel):
    files: List[ScannedFile]
    total_scanned: int
    resolved_count: int
