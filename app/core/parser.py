from elftools.common.exceptions import ELFError
from elftools.elf.elffile import ELFFile

from .models import ElfType, FileBitness, ScannedFile


def parse_elf_header(filepath: str, file_info: ScannedFile) -> ScannedFile:
    try:
        with open(filepath, 'rb') as f:
            try:
                elffile = ELFFile(f)
            except ELFError:
                return file_info

            file_info.is_elf = True

            if elffile.elfclass == 32:
                file_info.bitness = FileBitness.BITS_32
            elif elffile.elfclass == 64:
                file_info.bitness = FileBitness.BITS_64

            e_type = elffile.header.e_type
            if e_type == 'ET_EXEC':
                file_info.elf_type = ElfType.ET_EXEC
            elif e_type == 'ET_DYN':
                file_info.elf_type = ElfType.ET_DYN

            section = elffile.get_section_by_name('.dynamic')
            if section:
                for tag in section.iter_tags():
                    if tag.entry.d_tag == 'DT_NEEDED':
                        file_info.raw_dependencies.append(tag.needed)

    except (OSError, PermissionError):
        pass

    return file_info
