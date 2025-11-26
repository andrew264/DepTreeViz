import threading


class ScanState:
    def __init__(self):
        self._lock = threading.Lock()
        self.status = "IDLE"
        self.message = ""
        self.total_files = 0
        self.processed_files = 0

    def start_scan(self):
        with self._lock:
            self.status = "SCANNING"
            self.message = "Indexing files..."
            self.total_files = 0
            self.processed_files = 0

    def set_total(self, total: int):
        with self._lock:
            self.total_files = total

    def increment_progress(self, count: int = 1):
        with self._lock:
            self.processed_files += count

    def start_resolution(self):
        with self._lock:
            self.status = "RESOLVING"
            self.message = "Resolving dependencies..."
            self.processed_files = 0
            self.total_files = 0

    def finish(self):
        with self._lock:
            self.status = "IDLE"
            self.message = "Done"

    def get_status(self):
        with self._lock:
            return {
                "status": self.status, "message": self.message, "total": self.total_files, "processed": self.processed_files
            }


scan_state = ScanState()
