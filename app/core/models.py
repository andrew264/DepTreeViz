from enum import Enum
from typing import List, Optional

from pydantic import BaseModel


class ElfType(str, Enum):
    ET_EXEC = "ET_EXEC"
    ET_DYN = "ET_DYN"
    UNKNOWN = "UNKNOWN"


class FileBitness(int, Enum):
    BITS_32 = 32
    BITS_64 = 64
    UNKNOWN = 0


class ResolutionStatus(str, Enum):
    RESOLVED = "RESOLVED"
    UNRESOLVED = "UNRESOLVED"


class SymbolType(str, Enum):
    IMPORT = "IMPORT"
    EXPORT = "EXPORT"


class DependencyLink(BaseModel):
    name: str
    status: ResolutionStatus
    resolved_path: Optional[str] = None


class ElfSymbol(BaseModel):
    name: str
    type: SymbolType


class ScannedFile(BaseModel):
    path: str
    filename: str
    is_symlink: bool
    symlink_target: Optional[str] = None
    is_elf: bool = False
    bitness: FileBitness = FileBitness.UNKNOWN
    elf_type: ElfType = ElfType.UNKNOWN
    raw_dependencies: List[str] = []
    resolved_dependencies: List[DependencyLink] = []
    symbols: List[ElfSymbol] = []
