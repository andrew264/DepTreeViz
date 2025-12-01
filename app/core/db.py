import os
import sqlite3
from typing import Dict, List, Optional, Tuple

from .models import DependencyLink, ElfType, FileBitness, ResolutionStatus, ScannedFile

DB_PATH = "scan.db"


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    if os.path.exists(DB_PATH):
        os.remove(DB_PATH)

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("PRAGMA journal_mode=WAL;")
    cursor.execute("PRAGMA synchronous=NORMAL;")

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS files (
            path TEXT PRIMARY KEY,
            filename TEXT,
            is_symlink INTEGER,
            symlink_target TEXT,
            is_elf INTEGER,
            bitness INTEGER,
            elf_type TEXT
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS dependencies (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source_path TEXT,
            dependency_name TEXT,
            resolved_path TEXT,
            status TEXT,
            FOREIGN KEY(source_path) REFERENCES files(path)
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS symbols (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            file_path TEXT,
            name TEXT,
            type TEXT,
            FOREIGN KEY(file_path) REFERENCES files(path)
        )
    """)

    cursor.execute("CREATE INDEX IF NOT EXISTS idx_filename ON files(filename)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_dep_source ON dependencies(source_path)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_dep_resolved ON dependencies(resolved_path)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_symlink_target ON files(symlink_target)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_symbol_name ON symbols(name)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_symbol_file ON symbols(file_path)")

    conn.commit()
    conn.close()


def insert_files_batch(files: List[ScannedFile]):
    conn = get_connection()
    cursor = conn.cursor()

    file_data = []
    dep_data = []
    symbol_data = []

    for f in files:
        file_data.append((f.path, f.filename, 1 if f.is_symlink else 0, f.symlink_target, 1 if f.is_elf else 0, f.bitness.value, f.elf_type.value))

        for dep in f.raw_dependencies:
            dep_data.append((f.path, dep, None, ResolutionStatus.UNRESOLVED.value))

        for sym in f.symbols:
            symbol_data.append((f.path, sym.name, sym.type.value))

    cursor.executemany("""
        INSERT OR REPLACE INTO files (path, filename, is_symlink, symlink_target, is_elf, bitness, elf_type)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, file_data)

    cursor.executemany("""
        INSERT INTO dependencies (source_path, dependency_name, resolved_path, status)
        VALUES (?, ?, ?, ?)
    """, dep_data)

    if symbol_data:
        cursor.executemany("""
            INSERT INTO symbols (file_path, name, type)
            VALUES (?, ?, ?)
        """, symbol_data)

    conn.commit()
    conn.close()


def get_all_elf_files_with_unresolved_deps() -> List[Tuple[str, int, List[str]]]:
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT f.path, f.bitness 
        FROM files f
        WHERE f.is_elf = 1 AND f.is_symlink = 0
    """)

    files = cursor.fetchall()
    result = []

    for row in files:
        path = row['path']
        bitness = row['bitness']

        cursor.execute("SELECT dependency_name FROM dependencies WHERE source_path = ? AND status = 'UNRESOLVED'", (path,))
        deps = [r['dependency_name'] for r in cursor.fetchall()]

        if deps:
            result.append((path, bitness, deps))

    conn.close()
    return result


def find_candidate_paths(filename: str, bitness: int) -> List[str]:
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT path FROM files 
        WHERE filename = ? AND (bitness = ? OR bitness = 0)
    """, (filename, bitness))

    rows = cursor.fetchall()
    conn.close()

    return [r['path'] for r in rows]


def update_dependency_resolution_batch(updates: List[Tuple[str, str, str, str]]):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.executemany("""
        UPDATE dependencies 
        SET resolved_path = ?, status = ?
        WHERE source_path = ? AND dependency_name = ?
    """, updates)

    conn.commit()
    conn.close()


def search_files(query: str) -> List[Dict]:
    conn = get_connection()
    cursor = conn.cursor()

    like_query = f"%{query}%"
    cursor.execute("""
        SELECT path, filename, is_symlink, symlink_target, bitness 
        FROM files 
        WHERE filename LIKE ? 
        LIMIT 50
    """, (like_query,))

    results = []
    for r in cursor.fetchall():
        results.append({
            "path": r['path'], "filename": r['filename'], "is_symlink": bool(r['is_symlink']), "symlink_target": r['symlink_target'], "bitness": r['bitness']
        })

    conn.close()
    return results


def get_file_details(path: str) -> Optional[ScannedFile]:
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM files WHERE path = ?", (path,))
    row = cursor.fetchone()

    if not row:
        conn.close()
        return None

    f = ScannedFile(path=row['path'], filename=row['filename'], is_symlink=bool(row['is_symlink']), symlink_target=row['symlink_target'], is_elf=bool(row['is_elf']),
                    bitness=FileBitness(row['bitness']), elf_type=ElfType(row['elf_type']))

    cursor.execute("SELECT dependency_name, status, resolved_path FROM dependencies WHERE source_path = ?", (path,))
    dep_rows = cursor.fetchall()

    for dr in dep_rows:
        f.resolved_dependencies.append(DependencyLink(name=dr['dependency_name'], status=ResolutionStatus(dr['status']), resolved_path=dr['resolved_path']))
        f.raw_dependencies.append(dr['dependency_name'])

    conn.close()
    return f


def get_subgraph(targets: List[str], upstream_depth: int, downstream_depth: int) -> List[ScannedFile]:
    conn = get_connection()
    cursor = conn.cursor()

    nodes_to_fetch = set(targets)

    current_layer = set(targets)
    for _ in range(upstream_depth):
        if not current_layer:
            break

        placeholders = ','.join('?' * len(current_layer))
        cursor.execute(f"""
            SELECT resolved_path FROM dependencies 
            WHERE source_path IN ({placeholders}) 
            AND resolved_path IS NOT NULL
        """, list(current_layer))

        parents = {r['resolved_path'] for r in cursor.fetchall()}
        new_parents = parents - nodes_to_fetch
        nodes_to_fetch.update(parents)
        current_layer = new_parents

    current_layer = set(targets)
    for _ in range(downstream_depth):
        if not current_layer:
            break

        placeholders = ','.join('?' * len(current_layer))
        cursor.execute(f"""
            SELECT source_path FROM dependencies 
            WHERE resolved_path IN ({placeholders})
        """, list(current_layer))

        children = {r['source_path'] for r in cursor.fetchall()}
        new_children = children - nodes_to_fetch
        nodes_to_fetch.update(children)
        current_layer = new_children

    conn.close()

    results = []
    for path in nodes_to_fetch:
        f_obj = get_file_details(path)
        if f_obj:
            results.append(f_obj)

    return results


def get_reverse_dependencies(path: str) -> List[Dict]:
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT DISTINCT f.path, f.filename, f.is_symlink, f.symlink_target, f.bitness
        FROM dependencies d
        JOIN files f ON f.path = d.source_path
        WHERE d.resolved_path = ?
    """, (path,))

    rows = cursor.fetchall()
    conn.close()

    results = []
    for r in rows:
        results.append({
            "path": r['path'], "filename": r['filename'], "is_symlink": bool(r['is_symlink']), "symlink_target": r['symlink_target'], "bitness": r['bitness']
        })
    return results


def get_incoming_symlinks(path: str) -> List[Dict]:
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT path, filename, is_symlink, symlink_target, bitness
        FROM files
        WHERE symlink_target = ?
    """, (path,))

    rows = cursor.fetchall()
    conn.close()

    results = []
    for r in rows:
        results.append({
            "path": r['path'], "filename": r['filename'], "is_symlink": bool(r['is_symlink']), "symlink_target": r['symlink_target'], "bitness": r['bitness']
        })
    return results


def search_symbols(query: str) -> List[Dict]:
    conn = get_connection()
    cursor = conn.cursor()

    like_query = f"%{query}%"
    cursor.execute("""
        SELECT s.name, s.type, f.path, f.filename, f.is_symlink, f.symlink_target, f.bitness
        FROM symbols s
        JOIN files f ON f.path = s.file_path
        WHERE s.name LIKE ?
        LIMIT 50
    """, (like_query,))

    results = []
    for r in cursor.fetchall():
        results.append({
            "symbol": r['name'], "type": r['type'], "file": {
                "path": r['path'], "filename": r['filename'], "is_symlink": bool(r['is_symlink']), "symlink_target": r['symlink_target'], "bitness": r['bitness']
            }
        })

    conn.close()
    return results


def get_file_symbols(path: str) -> Dict:
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT name, type FROM symbols WHERE file_path = ?", (path,))
    all_symbols = cursor.fetchall()

    my_exports = [r['name'] for r in all_symbols if r['type'] == 'EXPORT']
    my_imports = {r['name'] for r in all_symbols if r['type'] == 'IMPORT'}

    cursor.execute("""
        SELECT resolved_path, dependency_name 
        FROM dependencies 
        WHERE source_path = ? AND status = 'RESOLVED'
    """, (path,))
    deps = cursor.fetchall()

    imports_map = {}

    for dep in deps:
        if not my_imports:
            break

        r_path = dep['resolved_path']
        d_name = dep['dependency_name']

        cursor.execute("""
            SELECT name FROM symbols 
            WHERE file_path = ? AND type = 'EXPORT'
        """, (r_path,))

        dep_exports = {r['name'] for r in cursor.fetchall()}

        matched = my_imports.intersection(dep_exports)
        if matched:
            imports_map[d_name] = sorted(list(matched))
            my_imports -= matched

    if my_imports:
        imports_map["Unknown / Unresolved"] = sorted(list(my_imports))

    conn.close()

    return {
        "exports": sorted(my_exports), "imports": imports_map
    }


def get_dependency_reasons(source_path: str, target_path: str) -> List[str]:
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT DISTINCT name FROM symbols 
        WHERE file_path = ? AND type = 'IMPORT'
        AND name IN (
            SELECT name FROM symbols WHERE file_path = ? AND type = 'EXPORT'
        )
        ORDER BY name ASC
    """, (source_path, target_path))

    results = [r['name'] for r in cursor.fetchall()]
    conn.close()
    return results
