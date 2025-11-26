import functools
import os
from typing import Dict, List, Tuple

from .db import (find_candidate_paths, get_all_elf_files_with_unresolved_deps, update_dependency_resolution_batch)
from .models import ResolutionStatus
from .state import scan_state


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


def resolve_graph():
    scan_state.start_resolution()

    files_to_resolve = get_all_elf_files_with_unresolved_deps()
    scan_state.set_total(len(files_to_resolve))

    candidate_cache: Dict[Tuple[str, int], List[str]] = {}

    batch_updates = []
    BATCH_SIZE = 2000

    count = 0

    for source_path, bitness, deps in files_to_resolve:
        for dep_name in deps:
            cache_key = (dep_name, bitness)

            if cache_key in candidate_cache:
                candidates = candidate_cache[cache_key]
            else:
                candidates = find_candidate_paths(dep_name, bitness)
                candidate_cache[cache_key] = candidates

            if not candidates:
                continue

            if len(candidates) == 1:
                winner = candidates[0]
            else:
                sorted_candidates = sorted(candidates, key=lambda c: get_directory_distance(source_path, c))
                winner = sorted_candidates[0]

            if winner:
                batch_updates.append((winner, ResolutionStatus.RESOLVED.value, source_path, dep_name))

        if len(batch_updates) >= BATCH_SIZE:
            update_dependency_resolution_batch(batch_updates)
            batch_updates = []

        count += 1
        if count % 50 == 0:
            scan_state.increment_progress(50)

    if batch_updates:
        update_dependency_resolution_batch(batch_updates)

    scan_state.increment_progress(count % 50)

    get_directory_distance.cache_clear()
    scan_state.finish()
