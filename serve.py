"""Optional local preview server. The simulator also opens directly from index.html."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Virtual I/O Lab local preview")
    parser.add_argument("--port", type=int, default=8794)
    args = parser.parse_args()
    directory = Path(__file__).resolve().parent
    handler = partial(SimpleHTTPRequestHandler, directory=str(directory))
    print(f"Virtual I/O Lab: http://127.0.0.1:{args.port}/", flush=True)
    print("Keep this window open. Press Control+C to stop.", flush=True)
    try:
        ThreadingHTTPServer(("127.0.0.1", args.port), handler).serve_forever()
    except KeyboardInterrupt:
        print("Preview stopped.")
