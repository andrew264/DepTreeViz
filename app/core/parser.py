from elftools.common.exceptions import ELFError
from elftools.elf.elffile import ELFFile

from .models import ElfSymbol, ElfType, FileBitness, ScannedFile, SymbolType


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

            dynamic = elffile.get_section_by_name('.dynamic')
            if dynamic:
                for tag in dynamic.iter_tags():
                    if tag.entry.d_tag == 'DT_NEEDED':
                        file_info.raw_dependencies.append(tag.needed)

            dynsym = elffile.get_section_by_name('.dynsym')
            if dynsym:
                for sym in dynsym.iter_symbols():
                    if not sym.name:
                        continue

                    if sym['st_shndx'] == 'SHN_UNDEF':
                        s_type = SymbolType.IMPORT
                    else:
                        s_type = SymbolType.EXPORT

                    file_info.symbols.append(ElfSymbol(name=sym.name, type=s_type))

    except (OSError, PermissionError):
        pass

    return file_info
