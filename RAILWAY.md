# BreathDX on Railway

One service serves the existing API, admin dashboard at `/admin/`, and mobile
browser app at `/mobile/`. This deploys the browser version of the mobile app;
it does not distribute an Android APK.

The provider's bare domain `https://breathdx.up.railway.app` redirects to
`/admin/`. A lightweight second service, built from `deploy/mobile-gateway`,
serves the mobile app directly at its own Railway domain. It proxies to the
same backend over verified HTTPS, preserving one database and scan reservation.
Public mobile address: `https://breathdx-mobile.up.railway.app/`.
This service adds resource usage to the existing hosting allowance.
Deploy it with `railway up ./deploy/mobile-gateway --path-as-root --no-gitignore
--service breathdx-mobile`. Its public domain targets port 8080. It requires no
database volume, copied patient records, or authentication secrets.

## Service configuration

- Build: root `Dockerfile`; health check `/health` (configured in `railway.json`).
- Attach a persistent volume mounted at `/data`.
- Set `BREATHDX_DATABASE_URL=sqlite:////data/breathdx.db`.
- Set `BREATHDX_SECRET_KEY` to a cryptographically random secret of at least 32 characters.
- Set `BREATHDX_DEVICE_TOKEN` to a separate cryptographically random secret.
- Keep one replica and one Uvicorn worker: the current device reservation is held in memory.
- Enable a Railway HTTPS domain targeting the injected `PORT`.

## Email (verification, temporary passwords, password reset)

Railway blocks outbound SMTP on most plans, so the hosted app sends email through
the Brevo HTTP API. Create a free Brevo account, verify the sender address under
*Senders, Domains & Dedicated IPs*, create an API key under *SMTP & API*, then set:

- `BREVO_API_KEY` — the Brevo API key (secret; never commit it).
- `EMAIL_FROM_ADDRESS` — the verified sender address.
- `EMAIL_FROM_NAME` — `BreathDx`.
- `PUBLIC_WEB_URL` — `https://breathdx.up.railway.app/admin` (base of emailed links and logo).
- `PUBLIC_PATIENT_APP_URL` — `https://breathdx-mobile.up.railway.app`.

Without `BREVO_API_KEY` (or `SMTP_HOST`) nothing is delivered, and the hosted app
deliberately does not write email contents to its logs. Optional tuning:
`BREATHDX_VERIFY_EMAIL_HOURS` (24), `BREATHDX_RESET_PASSWORD_MINUTES` (30),
`BREATHDX_TEMP_PASSWORD_HOURS` (72), `BREATHDX_SCAN_REMINDER_DAYS` (7).

Do not set the optional local reading-sync configuration on this service.
The cloud database starts empty; local users and records are not uploaded.
Register a provider in the admin app, then create patient accounts there.
Existing records require a deliberate, separate migration.

## Upload from this laptop

Run `./prepare-railway.ps1` to create an allowlisted source package under
`tmp/railway-upload`. Upload that directory using the official Railway CLI:

```powershell
npx @railway/cli up ./tmp/railway-upload --path-as-root --no-gitignore --service breathdx
```

The staging directory contains source and the supplied SVR model, excluding
local databases, `.env` files, Wi-Fi credentials, firmware and build caches.
Docker also uses an allowlist to restrict the build context.

## Device connection after deployment

The ESP32 sketch now targets `https://breathdx.up.railway.app`,
validates its server certificate using `railway_ca.h`, synchronizes its clock
with NTP, and sends the private `X-Device-Token` header with device requests.
The key belongs in the ignored `cloud_config.h` (see `cloud_config.example.h`).
Never embed this secret in either frontend or commit it to Git. If the key is
rotated on Railway, update this local header and flash the board again.

Upload the compiled sketch to the USB-connected ESP32. Keep its existing Wi-Fi
network connected to the internet. After each reset, allow the original five
minutes of MQ-138 warmup before starting a scan. Sensor sampling and DHT
handling are unchanged. The existing DHT failure fallback remains in the
sketch; inspect serial output to distinguish a sensor failure from real values.

The local `main:app` entry point remains available for existing laptop tests.
The cloud-only `railway_app:app` requires secrets and protects device endpoints.
