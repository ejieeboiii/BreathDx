"""Single-process cloud entry point, serving the landing page, both browser apps and the API."""
import hmac
import mimetypes
import os
from pathlib import Path

from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException

if not os.environ.get("BREATHDX_SECRET_KEY") or len(os.environ["BREATHDX_SECRET_KEY"]) < 32:
    raise RuntimeError("Set BREATHDX_SECRET_KEY to a random secret of at least 32 characters")
if not os.environ.get("BREATHDX_DEVICE_TOKEN"):
    raise RuntimeError("Set BREATHDX_DEVICE_TOKEN for the ESP32 connection")

# Hosted logs must never contain emailed passwords or links.
os.environ.setdefault("EMAIL_CONSOLE_SHOW_CONTENT", "0")

# Public landing page (Netlify). Set BREATHDX_LANDING_URL to "" to serve the bundled copy at / instead.
LANDING_URL = os.environ.get("BREATHDX_LANDING_URL", "https://breathdx.netlify.app/").strip()

from main import app


class BrowserApp(StaticFiles):
    async def get_response(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except HTTPException as exc:
            # Client-side routes need index.html; missing assets must remain 404.
            if exc.status_code == 404 and "." not in Path(path).name:
                return await super().get_response("index.html", scope)
            raise


@app.middleware("http")
async def protect_device_endpoints(request, call_next):
    if request.url.path == "/" and request.method in {"GET", "HEAD"}:
        # The public landing page lives on its own domain; send visitors there when it is configured.
        if LANDING_URL:
            return RedirectResponse(LANDING_URL, status_code=302)
        # Otherwise open the bundled copy (main.py's JSON status stays at /health and /docs).
        landing_index = landing_root / "index.html"
        if landing_index.is_file():
            return FileResponse(landing_index, media_type="text/html")
        return RedirectResponse("/admin/", status_code=302)
    if LANDING_URL and request.url.path.startswith("/downloads/") and request.method in {"GET", "HEAD"}:
        # The APK, manual and video are hosted with the landing page; keep old Railway links working.
        return RedirectResponse(LANDING_URL.rstrip("/") + request.url.path, status_code=302)
    if request.url.path.rstrip("/") in {
        "/readings/sensor", "/readings/listener/armed-patient", "/readings/listener/ping"
    }:
        provided = request.headers.get("X-Device-Token", "")
        if not hmac.compare_digest(provided, os.environ["BREATHDX_DEVICE_TOKEN"]):
            return JSONResponse({"detail": "Device authentication required"}, status_code=401)
    return await call_next(request)


@app.get("/apps", include_in_schema=False)
def browser_apps():
    return RedirectResponse("/admin/")


static_root = Path(os.environ.get("BREATHDX_STATIC_ROOT", "/app/static"))
app.mount("/admin", BrowserApp(directory=static_root / "admin", html=True), name="admin")
app.mount("/mobile", BrowserApp(directory=static_root / "mobile", html=True), name="mobile")

# Product landing page and APK download at the site root. Mounted last, so the API routes and the
# /admin and /mobile apps above always take precedence over it.
mimetypes.add_type("application/vnd.android.package-archive", ".apk")
mimetypes.add_type("image/webp", ".webp")  # not known to Python 3.11's built-in table
landing_root = static_root / "landing"
if landing_root.is_dir():
    app.mount("/", StaticFiles(directory=landing_root, html=True), name="landing")
