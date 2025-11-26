import os
from typing import List

from .models import ScannedFile
from .parser import parse_elf_header


def scan_directories(directories: List[str]) -> List[ScannedFile]:
    results = []

    for directory in directories:
        if not os.path.isdir(directory):
            continue

        for root, _, files in os.walk(directory):
            for filename in files:
                full_path = os.path.join(root, filename)

                info = ScannedFile(path=full_path, filename=filename, is_symlink=os.path.islink(full_path))

                if info.is_symlink:
                    try:
                        info.symlink_target = os.readlink(full_path)
                    except OSError:
                        pass
                    results.append(info)
                    continue

                info = parse_elf_header(full_path, info)

                if info.is_elf:
                    results.append(info)

    return results
