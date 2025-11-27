# Dependency Visualizer

This app indexes specified directory trees to locate `.so` and `executables`. It parses them to determine linkage requirements and constructs a relational graph of the system.

![Interface](images/screenshot1.webp)

![Interface](images/screenshot2.webp)
## Usage

Execute this using uv.

```bash
uv run uvicorn app.main:app
```