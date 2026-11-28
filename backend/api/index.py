import json
import sys
import traceback
from pathlib import Path

BACKEND_ROOT = str(Path(__file__).resolve().parent.parent)
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

try:
    from app.main import app  # noqa: E402, F401
except BaseException as exc:
    _err = f"{type(exc).__name__}: {exc}"
    _tb = traceback.format_exc().splitlines()[-12:]

    async def app(scope, receive, send):
        if scope.get("type") != "http":
            return
        payload = json.dumps(
            {
                "status": "import_error",
                "error": _err,
                "traceback": _tb,
                "cwd": str(Path.cwd()),
                "backend_root": BACKEND_ROOT,
                "sys_path": sys.path[:6],
            }
        ).encode("utf-8")
        await send(
            {
                "type": "http.response.start",
                "status": 500,
                "headers": [(b"content-type", b"application/json")],
            }
        )
        await send({"type": "http.response.body", "body": payload})
