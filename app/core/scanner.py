import concurrent.futures
import os
from typing import List, Tuple

from .db import init_db, insert_files_batch
from .models import ScannedFile
from .parser import parse_elf_header
from .state import scan_state


def _process_file(args: Tuple[str, str]) -> ScannedFile:
    full_path, filename = args
    info = ScannedFile(path=full_path, filename=filename, is_symlink=os.path.islink(full_path))

    if info.is_symlink:
        try:
            info.symlink_target = os.readlink(full_path)
        except OSError:
            pass
        return info

    return parse_elf_header(full_path, info)


def scan_directories(directories: List[str]):
    init_db()
    scan_state.start_scan()

    tasks = []
    for directory in directories:
        if not os.path.isdir(directory):
            continue

        for root, _, files in os.walk(directory):
            for filename in files:
                full_path = os.path.join(root, filename)
                tasks.append((full_path, filename))

    scan_state.set_total(len(tasks))

    batch_size = 250
    batch = []

    with concurrent.futures.ProcessPoolExecutor() as executor:
        for scanned_file in executor.map(_process_file, tasks):
            if scanned_file.is_symlink or scanned_file.is_elf:
                batch.append(scanned_file)

            if len(batch) >= batch_size:
                insert_files_batch(batch)
                batch = []

            scan_state.increment_progress()

    if batch:
        insert_files_batch(batch)
