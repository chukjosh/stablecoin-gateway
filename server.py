"""
server.py
A small web server for the Stablecoin Integration Gateway.

It does two things:
  1. Serves the website files from the "public" folder.
  2. Offers a tiny API that saves the audit log and the test results to the "data" folder,
     so the records are kept even if the browser storage is cleared.

It uses only the Python standard library, so nothing needs to be installed.

Run it:      python server.py
Then open:   http://localhost:8000

Options:     python server.py --port 9000
             python server.py --host 0.0.0.0     (lets other devices on your network connect)

The website also works without this server (open public/index.html in a browser).
In that case the records are kept in the browser only.
"""

import argparse
import json
import threading
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PROJECT_FOLDER = Path(__file__).resolve().parent
PUBLIC_FOLDER = PROJECT_FOLDER / "public"
DATA_FOLDER = PROJECT_FOLDER / "data"
AUDIT_LOG_FILE = DATA_FOLDER / "audit_log.json"
TEST_RESULTS_FILE = DATA_FOLDER / "test_results.json"

MAXIMUM_REQUEST_BYTES = 200_000     # protects the server from very large uploads
MAXIMUM_AUDIT_ENTRIES = 1000        # keeps the audit file a sensible size

file_lock = threading.Lock()        # one request writes to the files at a time


def read_json_file(file_path, default_value):
    """Reads a JSON file and returns default_value if it is missing or damaged."""
    try:
        with open(file_path, "r", encoding="utf-8") as file:
            return json.load(file)
    except (FileNotFoundError, json.JSONDecodeError):
        return default_value


def write_json_file(file_path, value):
    """Writes JSON safely by writing a temporary file first, then replacing the real one."""
    DATA_FOLDER.mkdir(parents=True, exist_ok=True)
    temporary_path = file_path.with_suffix(".tmp")
    with open(temporary_path, "w", encoding="utf-8") as file:
        json.dump(value, file, indent=2)
    temporary_path.replace(file_path)


class GatewayRequestHandler(SimpleHTTPRequestHandler):
    """Serves static files and handles the small /api/... routes."""

    # ----- helpers -----

    def send_json(self, payload, status=HTTPStatus.OK):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self):
        """Returns the parsed JSON body, or None if it is missing, too large or invalid."""
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return None
        if length <= 0 or length > MAXIMUM_REQUEST_BYTES:
            return None
        try:
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None

    # ----- routes -----

    def do_GET(self):
        if self.path == "/api/health":
            self.send_json({"status": "ok"})
        elif self.path == "/api/audit":
            with file_lock:
                entries = read_json_file(AUDIT_LOG_FILE, [])
            self.send_json({"entries": entries})
        elif self.path == "/api/results":
            with file_lock:
                results = read_json_file(TEST_RESULTS_FILE, None)
            self.send_json({"results": results})
        elif self.path.startswith("/api/"):
            self.send_json({"error": "Unknown API route"}, HTTPStatus.NOT_FOUND)
        else:
            super().do_GET()  # serve a file from the public folder

    def do_POST(self):
        if self.path == "/api/audit":
            entry = self.read_json_body()
            if not isinstance(entry, dict):
                self.send_json({"error": "Body must be a JSON object"}, HTTPStatus.BAD_REQUEST)
                return
            with file_lock:
                entries = read_json_file(AUDIT_LOG_FILE, [])
                entries.append(entry)
                write_json_file(AUDIT_LOG_FILE, entries[-MAXIMUM_AUDIT_ENTRIES:])
            self.send_json({"saved": True})
        elif self.path == "/api/audit/clear":
            with file_lock:
                write_json_file(AUDIT_LOG_FILE, [])
            self.send_json({"cleared": True})
        elif self.path == "/api/results":
            results = self.read_json_body()
            if not isinstance(results, dict):
                self.send_json({"error": "Body must be a JSON object"}, HTTPStatus.BAD_REQUEST)
                return
            with file_lock:
                write_json_file(TEST_RESULTS_FILE, results)
            self.send_json({"saved": True})
        else:
            self.send_json({"error": "Unknown API route"}, HTTPStatus.NOT_FOUND)

    def end_headers(self):
        # Stop the browser from caching files while you are editing them.
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, format_text, *arguments):
        print("[server] " + (format_text % arguments))


def main():
    parser = argparse.ArgumentParser(description="Serve the Stablecoin Integration Gateway website.")
    parser.add_argument("--host", default="127.0.0.1", help="address to listen on (default 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8000, help="port to listen on (default 8000)")
    arguments = parser.parse_args()

    DATA_FOLDER.mkdir(parents=True, exist_ok=True)
    handler_class = partial(GatewayRequestHandler, directory=str(PUBLIC_FOLDER))
    server = ThreadingHTTPServer((arguments.host, arguments.port), handler_class)
    print("Stablecoin Integration Gateway is running.")
    print("Open http://localhost:%d in your browser. Press Ctrl+C to stop." % arguments.port)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
