"""Run a short SDK session, close immediately, and try restoring its history.

Requires an installed SDK/runtime. The model runs on loopback. Run this file directly.
The temporary Harness home is retained for inspection.
"""

from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from tempfile import mkdtemp
from time import monotonic

from orbit_harness import Orbit, OrbitConfig
from manual_sdk_agent_smoke import MockCompletionHandler

root = Path(mkdtemp(prefix="orbit-shutdown-"))
with ThreadingHTTPServer(("127.0.0.1", 0), MockCompletionHandler) as server:
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        config = OrbitConfig(
            profile="sdk-minimal",
            api_key="sk-keyless-shutdown",
            base_url=f"http://127.0.0.1:{server.server_address[1]}",
            orbit_home=str(root / "home"),
            cwd=str(root),
            shutdown_timeout_seconds=1.0,
        )
        print("Test directory:", root)

        with Orbit(config) as harness:
            result = harness.run("Confirm the SDK reached the model endpoint.")
            started = monotonic()

        print(f"close() took {monotonic() - started:.3f}s")
        print("Reply:", result.final_response)
        if result.finish_reason != "completed":
            raise RuntimeError(f"Model turn failed ({result.finish_reason}); check the session log.")
        print("History files:", list((root / "home" / "sessions").rglob("*.jsonl")))

        # Recovery gets a separate budget so its own shutdown does not repeat the test.
        config.shutdown_timeout_seconds = 30.0
        with Orbit(config) as harness:
            harness.resume_session(result.session_id)
            print("History restored successfully:", result.session_id)
    finally:
        server.shutdown()
        thread.join(timeout=5)
