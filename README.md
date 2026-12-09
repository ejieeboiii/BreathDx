# BreathDx – Non-Invasive Diabetes Monitoring System Using Breath Analysis

BreathDx estimates a person's diabetes risk from a breath sample instead of a finger-prick
blood test. An ESP32 device with an MQ-138 gas sensor measures acetone in exhaled breath,
and a DHT22 sensor records temperature and humidity. The backend converts the sensor signal
to acetone concentration (ppm) and classifies it as **Normal**, **Pre-Diabetic** or
**Diabetic**. A Support Vector Regression (SVR) model then estimates blood glucose (mg/dL),
and the system gives a health suggestion.

Medical staff manage patients and review results in a web dashboard. Patients use a mobile
app (Android APK, or the same app in a browser) to start scans and follow their own
results, trends and health tips.

> BreathDx is a monitoring aid for a capstone project, not a medical diagnostic device.

## Hosted system

| What | URL |
|---|---|
| Medical staff web dashboard | https://breathdx.up.railway.app/admin/ |
| Patient app (browser version) | https://breathdx-mobile.up.railway.app/ |
| API health check | https://breathdx.up.railway.app/health |
| Landing page and APK download | https://breathdx.netlify.app/ (APK: https://breathdx.netlify.app/downloads/BreathDx-v1.0.0.apk) |
| User manual (PDF) | https://breathdx.netlify.app/downloads/BreathDx-User-Manual.pdf (copy in [docs/](docs/BreathDx-User-Manual.pdf)) |
| Demo video | https://breathdx.netlify.app/downloads/BreathDx-Demo-Video.mp4 (also plays on the landing page; script in [docs/demo-video/](docs/demo-video/script.md)) |

The test accounts for evaluation are given in the LMS submission (Section V table), not in
this repository. To create test accounts on your own copy, see
[Test accounts and sample data](#test-accounts-and-sample-data).

## User roles

| Role | Who | Where they work |
|---|---|---|
| **Medical staff (administrator)** | Doctors, nurses and clinic staff. They register themselves and verify their email. | Web dashboard |
| **Patient (regular user)** | People being monitored. Their accounts are created by medical staff. | Mobile app (APK or browser) |
| **Device** | The ESP32 breath analyser | Sends readings to the API |

## Features and modules

### Account and security
- **Medical staff registration with email verification.** A single-use verification link
  that expires (24 hours by default) is emailed after sign-up. Login is blocked until the
  email address is verified, and the link can be resent after a cooldown.
- **Administrator-created patient accounts.** Medical staff add a patient, and the system
  generates a secure temporary password and emails it to the patient. The password
  expires (72 hours by default).
- **Forced password change at first login.** Patients signing in with a temporary password
  must set a new one before they can use any other feature. The server enforces this, not
  only the app.
- **Forgot and reset password** for both roles. A single-use reset link that expires
  (30 minutes by default) is emailed. Using it invalidates older links and any temporary
  password. Responses do not reveal whether an email address is registered.
- **Change password** and **logout**. Every security event is recorded in the audit trail.
- **Branded HTML emails**: BreathDx logo, name and colours, in a responsive layout. Each
  email has a plain-text version.
- Passwords are stored as bcrypt hashes. Email tokens are stored only as SHA-256 hashes.
  Login uses JWT bearer tokens.

### Medical staff web dashboard
- **Dashboard**: summary cards (patients; normal, elevated and high acetone readings), each
  patient's latest status with **patients needing attention listed first**, a review queue
  (missed scans, rising trends, latest result) and recent readings.
- **Patients**: add patients, **search by name or email**, filter with **glucose status chips**
  (All, Needs attention, Normal, Borderline, High, Very high, Low, Needs review, No readings
  yet) and a test-date range, sort by "Needs attention first", most recently tested or name,
  view details, reset a patient's password (emails a new temporary password) and delete
  patients.
- **Needs attention**: patients whose latest estimated glucose is low, very low, high, very
  high or needs review. The chip turns red when any patient needs attention.
- **Readings**: every reading with estimated glucose, glucose status, breath acetone (ppm)
  and test date; search, patient, status and date filters, a "needs attention only" filter,
  and a per-patient acetone chart. Readings can be deleted.
- **Trends and analytics**: tests, patients tested, mean estimated glucose and mean breath
  acetone for the last 7, 30 or 90 days; a glucose status breakdown; tests per day; daily
  mean acetone (all patients) or each test (one patient); and a list of patients needing
  attention.
- **Consistent labels**: one status set everywhere: Low, Very low, Normal, Borderline, High,
  Very high, Needs review (estimated glucose) and Normal, Elevated, High (breath acetone).
  Every table is paginated.
- **Activity Logs (audit trail)**: search and filter by text, role, module, action, status
  and date range. Each entry shows the user, role, action, module, description, date and
  time, and status.
- **Notifications**: a bell with an unread count and pop-up toasts that arrive in real time.
  Notifications can be marked as read or unread.

### Patient mobile app
- Login, forgot password and the first-login password change.
- **Dashboard**: latest result, and **Start Scan** to request a breath scan on the device.
  Medical staff are notified when the scan starts and when the result is saved.
- **My Results**: reading history with levels and suggestions.
- **My Trend**: chart of the patient's own readings.
- **Health Tips**: guidance based on the patient's latest level.
- **Notifications**: a bell, unread count and in-app banners in real time.

### Real-time notifications
- Delivered over WebSockets (`/notifications/ws`). The client authenticates with its first
  message, so tokens never appear in URLs or server logs. The client reconnects
  automatically and keeps read state in sync across open tabs.
- Generated from Activity Log entries:
  - new reading, or a reading that needs review;
  - failed or deleted reading;
  - patient account created or password reset;
  - patient activated (first password change);
  - failed login attempt and password changes (security notices);
  - email verified;
  - scan started.
- A **scheduled background task** runs hourly. It reminds patients who have not scanned in
  7 days and alerts their medical staff. Each reminder is sent at most once every 7 days.

### Activity logs and audit trail
- Records registration, email verification, login and logout (including failed logins),
  password changes and resets, patient creation and deletion, scan start and stop, and
  readings saved, rejected or deleted.
- **Append-only.** There is no API to edit or delete entries. The ORM refuses updates and
  deletes, and database triggers block `UPDATE` and `DELETE` on `activity_logs`.
- **Access is restricted.** Only medical staff can view the logs, and they see only their own
  activity and their patients' activity.

### Breath analysis and IoT
- ESP32 firmware (`iot-prototype/esp32`) reads the MQ-138 and DHT22 sensors and posts
  readings to `POST /readings/sensor`. On the hosted system it uses HTTPS and a private
  device token.
- Checks breath signal quality. Applies temperature and humidity compensation, converts the
  signal to ppm, classifies the diabetes level, and estimates glucose with the SVR model
  (`backend/models/glucose_svr.pkl`; training notes are in `backend/ml/`).

## Technologies

| Layer | Technology |
|---|---|
| Backend API | Python 3.11+, FastAPI, Uvicorn, SQLAlchemy 2, Pydantic 2, python-jose (JWT), passlib/bcrypt |
| Machine learning | scikit-learn (SVR), pandas, joblib |
| Database | SQLite (default and hosted, on a persistent volume). PostgreSQL is also supported. |
| Web dashboard | React 19, Vite, Tailwind CSS 3, React Router 7, Recharts, Axios |
| Mobile app | Expo SDK 54, React Native 0.81, React Navigation 7 |
| Real-time | WebSockets (FastAPI) and an asyncio background scheduler |
| Email | Brevo HTTP API (an SMTP fallback is also supported) |
| Hardware | ESP32, MQ-138 acetone sensor, DHT22 temperature and humidity sensor |
| Hosting | Railway (Docker). See [RAILWAY.md](RAILWAY.md). |

## Repository structure

```
backend/            FastAPI app, models, routes, email, notifications, audit, tests
  main.py           Local entry point (uvicorn main:app)
  railway_app.py    Hosted entry point (serves /admin and /mobile, protects device routes)
  seed_demo.py      Creates designated test accounts and sample readings
  export_schema.py  Regenerates the SQL schema files in database/
  .env.example      Backend configuration template
database/           Reference SQL schema (SQLite and PostgreSQL)
frontend-web/       React dashboard for medical staff
frontend-mobile/    Expo / React Native patient app
iot-prototype/      ESP32 firmware and sensor guide
deploy/             Mobile gateway service for Railway
Dockerfile          Single-image build used on Railway
```

## System requirements

**To run locally**
- Windows 10/11, macOS or Linux
- Python 3.11 or newer
- Node.js 20 or newer, with npm
- About 2 GB of free disk space for dependencies
- Optional: the Expo Go app or an Android device or emulator, for the mobile app
- Optional: Arduino IDE and an ESP32 board with MQ-138 and DHT22 sensors, for real scans

**To use the hosted system**
- A current browser: Chrome, Edge, Firefox or Safari
- Android 7.0 (API 24) or newer for the APK
- An internet connection

## Installation and running locally

### 1. Backend (API on port 8001)

```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate      macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # Windows: copy .env.example .env  — then edit the values
uvicorn main:app --reload --host 0.0.0.0 --port 8001
```

On Windows, `backend/setup.bat` and `backend/start-server.bat` do the same steps.
Interactive API documentation is at http://localhost:8001/docs.

### 2. Web dashboard (port 5173)

```bash
cd frontend-web
npm install
npm run dev
```

Open http://localhost:5173. During development, Vite forwards API and WebSocket calls to the
backend on port 8001.

### 3. Patient mobile app

```bash
cd frontend-mobile
npm install
cp .env.example .env        # set EXPO_PUBLIC_API_URL to http://<your-computer-LAN-IP>:8001
npx expo start
```

Scan the QR code with Expo Go, press `a` for an Android emulator, or press `w` for the
browser version. The phone and the computer must be on the same Wi-Fi network.

### 4. Device (optional)

See [iot-prototype/README.md](iot-prototype/README.md) for wiring, configuration and flashing.

## Database setup

No manual setup is needed. On first start the backend creates every table, adds any newer
columns to older databases, and installs the audit-log protection triggers.

- Default: a SQLite file at `backend/diabetes_monitoring.db`.
- Any other database: set `BREATHDX_DATABASE_URL`, for example
  `postgresql://user:password@host:5432/breathdx`.
- Reference schema: [database/schema.sqlite.sql](database/schema.sqlite.sql) and
  [database/schema.postgresql.sql](database/schema.postgresql.sql).
  If you change `backend/models.py`, regenerate them with `python export_schema.py`.

| Table | Purpose |
|---|---|
| `medical_personnel` | Medical staff accounts, with email verification status |
| `patients` | Patient accounts, with the temporary-password flag and expiry |
| `readings` | Breath analysis results |
| `activity_logs` | Append-only audit trail |
| `notifications` | In-app notifications |
| `email_tokens` | Hashed, single-use verification and reset tokens |

## Environment variables

Copy [backend/.env.example](backend/.env.example) to `backend/.env`. Variables set in the
real environment override the file. **Never commit `.env` files or real keys.**

| Variable | Required | Purpose |
|---|---|---|
| `BREATHDX_SECRET_KEY` | Yes (hosted) | Signs login tokens. Use a random value of at least 32 characters. |
| `BREATHDX_DATABASE_URL` | No | Database URL. Defaults to local SQLite. |
| `BREATHDX_DEVICE_TOKEN` | Yes (hosted) | Shared secret the ESP32 sends with readings |
| `BREVO_API_KEY` | For real email | Brevo API key |
| `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME` | For real email | Sender address (verified in Brevo) and sender name |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` | No | SMTP instead of Brevo |
| `EMAIL_CONSOLE_SHOW_CONTENT` | No | `1` prints emails to the console when no email provider is set |
| `PUBLIC_WEB_URL` | Yes (hosted) | Base URL of the web dashboard, used in emailed links and the logo |
| `PUBLIC_PATIENT_APP_URL` | No | Patient app link in patient emails |
| `BREATHDX_VERIFY_EMAIL_HOURS`, `BREATHDX_RESET_PASSWORD_MINUTES`, `BREATHDX_TEMP_PASSWORD_HOURS` | No | Expiry times for links and temporary passwords |
| `BREATHDX_SCAN_REMINDER_DAYS`, `BREATHDX_SCHEDULER_INTERVAL_SECONDS`, `BREATHDX_DISABLE_SCHEDULER` | No | Scheduled reminder settings |

Without `BREVO_API_KEY` or `SMTP_HOST`, the local server prints emails to its console
instead of sending them. This lets you test the flows offline.

Front-end templates: [frontend-web/.env.example](frontend-web/.env.example) and
[frontend-mobile/.env.example](frontend-mobile/.env.example).

## Test accounts and sample data

`backend/seed_demo.py` creates one verified **medical staff (administrator)** account and
one **patient** account linked to it, plus nine sample readings spread over the past four
weeks. It never sends email or deletes anything, and running it again changes nothing.

```bash
cd backend
# Optional: choose the passwords. Otherwise strong random ones are generated and printed once.
#   BREATHDX_SEED_PROVIDER_PASSWORD=...  BREATHDX_SEED_PATIENT_PASSWORD=...
python seed_demo.py --provider-email staff@example.com --patient-email patient@example.com
```

Use `--reset-passwords` to set new passwords on test accounts that already exist.

## Running the tests

```bash
cd backend
python -m unittest discover -s tests
```

## Deployment

The hosted system runs on Railway as a single Docker image. It serves the API, the web
dashboard at `/admin/` and the patient browser app at `/mobile/`. A small gateway service
serves the patient app at its own domain. For setup, environment variables and the upload
command, see [RAILWAY.md](RAILWAY.md).

The landing page (`landing/`) and the APK download are hosted separately on Netlify at
https://breathdx.netlify.app/. The Railway site root redirects there (set
`BREATHDX_LANDING_URL` to change the target, or to an empty value to serve the bundled copy).
To publish an update, copy the release APK to `landing/downloads/BreathDx-v1.0.0.apk`, then run:

```bash
npx netlify-cli deploy --prod --dir landing --site breathdx
```

## Development team

| Name | Role and responsibilities |
|---|---|
| Ed Anthony Medina | Developer |
| Welson Jic Pakiding | System Analyst |
| Kian Balani | Documentation Team |

Institution: Davao del Norte State College — Group BreathDx
