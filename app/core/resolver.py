import functools
import os
from typing import Dict, List

from .models import DependencyLink, FileBitness, ResolutionStatus, ScannedFile


@functools.lru_cache(maxsize=10000)
def get_directory_distance(path_a: str, path_b: str) -> int:
    dir_a = os.path.dirname(path_a)
    dir_b = os.path.dirname(path_b)

    if dir_a == dir_b:
        return 0

    parts_a = dir_a.split(os.sep)
    parts_b = dir_b.split(os.sep)

    common_len = 0
    min_len = min(len(parts_a), len(parts_b))
    for i in range(min_len):
        if parts_a[i] == parts_b[i]:
            common_len += 1
        else:
            break

    dist_a = len(parts_a) - common_len
    dist_b = len(parts_b) - common_len

    return dist_a + dist_b


def resolve_graph(files: List[ScannedFile]) -> List[ScannedFile]:
    file_index: Dict[str, List[ScannedFile]] = {}

    for f in files:
        if f.filename not in file_index:
            file_index[f.filename] = []
        file_index[f.filename].append(f)

    for f in files:
        if not f.is_elf:
            continue

        for dep_name in f.raw_dependencies:
            link = DependencyLink(name=dep_name, status=ResolutionStatus.UNRESOLVED)
            candidates = file_index.get(dep_name, [])
            valid_candidates = [c for c in candidates if c.bitness == f.bitness or c.bitness == FileBitness.UNKNOWN]

            if not valid_candidates:
                f.resolved_dependencies.append(link)
                continue

            valid_candidates.sort(key=lambda c: get_directory_distance(f.path, c.path))

            winner = valid_candidates[0]
            link.status = ResolutionStatus.RESOLVED
            link.resolved_path = winner.path

            f.resolved_dependencies.append(link)

    get_directory_distance.cache_clear()
    return files
