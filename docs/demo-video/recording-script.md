# BreathDx – System Demo Video: Recording Script

This is the **real screen-recorded demo** required by the Capstone checklist (Section III.1).
It must show the live system doing real transactions, real emails arriving in a real inbox,
and notifications appearing without refreshing. The animated promo video can be used as the
opening (or kept on the website), but it does not replace this recording.

Target length: **about 14 minutes**. Record each scene as a separate clip; small mistakes can be
cut out afterwards.

---

## 1. Before you record (prepare once)

### Accounts (these also become your designated test accounts for Section V)
Create **two new Gmail accounts used only for testing** (do not use anyone's personal email):

| Role | Example name | Used in |
|---|---|---|
| Medical staff (administrator) | `breathdx.staff.test@gmail.com` | Registered on camera in Scene 3 |
| Patient (regular user) | `breathdx.patient.test@gmail.com` | Created by staff on camera in Scene 5 |

Keep the final passwords in a private note. You will put them in the LMS test-accounts table.

### Equipment
- **Computer** with Chrome and **OBS Studio** (free): canvas and output 1920×1080, 30 fps,
  MP4 recording. Add a microphone if someone narrates live.
- **Android phone** with the BreathDx APK (build 5) **not yet installed**. To show the phone
  on the recording, mirror it to the computer with **scrcpy** (free), or use the phone's own
  screen recorder and add the clip later.
- **BreathDx breath device**: powered on, on Wi-Fi, warmed up for at least 3 minutes.
- Two Chrome windows side by side for the real-time scenes:
  - **left**: the staff dashboard (`https://breathdx.up.railway.app/admin/`);
  - **right**: Gmail, or the patient app in the browser.

### Clean screen
- Close unrelated tabs, hide the bookmarks bar, turn on "Do not disturb".
- Use Chrome zoom 110–125% so text is readable on video.
- Sign out of personal accounts in the recording browser profile (use a new Chrome profile).
- Empty the test inboxes before you start.

---

## 2. Scenes

Each scene lists **what to do**, **what to say** (narration) and **what the evaluator must see**.

### Scene 1 – Introduction (0:00–0:45)
- Show the BreathDx website: `https://breathdx.netlify.app/`
- **Say:** "This is BreathDx, a non-invasive diabetes monitoring system using breath analysis.
  A breath device measures acetone in exhaled breath, and the system estimates the patient's
  blood glucose. It has two roles: medical staff, who act as administrators and use the web
  dashboard, and patients, who use the Android app."
- **Must see:** project name, purpose, both user roles.

### Scene 2 – Landing page and APK installation (0:45–2:15)
1. Scroll through the website: About, Features, Screenshots, Demo, Requirements, Download,
   Manual, Team, footer.
2. Click **User Manual** to show that the PDF downloads.
3. On the phone, open the website and tap **Download APK**, then install it
   (allow "Install unknown apps", then "Install anyway" if Play Protect asks).
4. Show the **BreathDx icon** on the home screen.
- **Must see:** working APK download button, installation, app icon.

### Scene 3 – Staff registration and email verification (2:15–4:00)
1. Open the staff dashboard and choose the **Register** tab.
2. Register with the staff test Gmail. Show the "check your email" message.
3. Try to **log in before verifying**: show that it is blocked, with the message and the
   **Resend verification email** option.
4. Switch to Gmail: open the **branded BreathDx verification email**. Pause on it for
   2–3 seconds so the logo, colours and instructions are readable.
5. Click the link and show the "email verified" page, then log in.
- **Must see:** verification email in a real inbox, branded template, login blocked until
  verified, successful login after verification.

### Scene 4 – Staff dashboard tour (4:00–4:45)
- Show the summary cards, the **Patient reading status** table ("patients needing attention
  are listed first"), the review queue and recent readings.
- Point out the **bell** and its unread count.

### Scene 5 – Administrator-created patient account (4:45–5:45)
1. **Patients → + Add Patient**. Fill in the patient test Gmail and the other fields, then
   click **Save Patient**.
2. Show the green **"temporary credentials emailed"** box.
3. Switch to the patient Gmail and open the **branded email with the temporary password**.
- **Must see:** automatically generated temporary password, sent by real email, branded email.

### Scene 6 – Forced password change at first login, with a live notification (5:45–7:00)
Use the split screen: **staff dashboard on the left, phone (scrcpy) on the right**.
1. On the phone, open BreathDx and sign in with the **temporary password**.
2. Show the **"Create your new password"** screen. The app cannot be used until the password
   is changed.
3. Set the new password and tap **Save and continue**.
4. **Without touching the staff window**, show the toast and bell count appearing:
   **"<Patient> activated their account"**.
- **Say:** "I did not refresh the staff page – the notification arrived in real time."
- **Must see:** forced password change, real-time notification without refresh.

### Scene 7 – Breath scan with real-time notifications (7:00–9:00)
Keep the split screen.
1. On the phone, tap the round **Scan** button, then **Start my scan**.
2. On the left, the staff toast **"<Patient> started a breath scan"** appears (no refresh).
3. Press the button on the device and breathe out steadily for 6–8 seconds, 2–3 cm from the
   sensor. Film the device with a phone camera if you can, or describe it.
4. The result appears on the phone, with the notification **"Your breath scan is complete"**.
5. On the left, the staff toast **"New reading for <Patient>"** appears, the bell count goes
   up, and the new reading shows on the dashboard.
- **Must see:** an actual system transaction (a real reading saved), and real-time
  notifications on both sides without refreshing.
- Take **2–3 more scans** (before or after recording) so the evaluator has sample data.

### Scene 8 – Notifications panel (9:00–9:30)
- Staff: open **Notifications**. Show **Mark read**, **Mark unread**, the **Unread** filter
  and **Mark all as read**. Show the bell count changing.
- Patient: tap the bell in the app and show the same.

### Scene 9 – Patient app features (9:30–10:15)
- Home (latest result, temperature and humidity, 7-day average, trend), **Results**,
  **Trend** (30-day chart), **Tips**, then sign out.

### Scene 10 – Staff features: search, attention, readings, analytics (10:15–11:45)
1. **Patients**: search by **name**, then by **email**. Click the status chips, including
   **Needs attention**. Change **Sort by**. Open **View Details**.
2. **Readings**: filter by patient and status, tick **Show only readings that need
   attention**, choose one patient to show the chart, show the pagination.
3. **Trends**: switch between 7, 30 and 90 days; show the status breakdown, tests per day,
   the acetone chart and **Patients needing attention**.

### Scene 11 – Forgot password and reset password (11:45–13:00)
1. Sign out. On the sign-in page (staff or patient), click **Forgot password?**, enter the
   email and click **Email me a reset link**. Show the success message.
2. Open the **branded reset email** in Gmail and click the link.
3. Enter a new password twice and click **Save new password**. Show the success message,
   then sign in with the new password.
4. **Single-use proof:** click the **same reset link again** and show the "invalid or
   expired link" error.
5. **Error message proof:** try signing in with a wrong password and show the error. If it
   was the patient account, the patient gets a **"Failed sign-in attempt"** notification.
- **Must see:** reset by real email without administrator help, link usable only once,
  success and error messages.

### Scene 12 – Activity Logs and audit trail (13:00–14:00)
1. Staff: open **Activity Logs**. Show the entries created during this recording:
   registration, email verification, logins, patient created, password changed, scan
   started, reading saved, password reset, failed sign-in.
2. Point out the columns: date and time, user, role, module, action, description, status.
3. Use search and the filters (role, module, action, status, date range).
- **Say:** "Logs are read-only. There is no edit or delete option, and the database rejects
  any change to them."

### Scene 13 – Closing (14:00–14:20)
- Sign out. Show the website again.
- **Say:** "BreathDx – breathe today, a healthier tomorrow. Download the app at
  breathdx.netlify.app." Show the team names.

---

## 3. Checklist coverage (Section III.1)

| Checklist item | Scene |
|---|---|
| Introduce the project, name and purpose | 1 |
| All features, modules and end-to-end workflows | 2–12 |
| All user roles (staff/administrator, patient) | 3–11 |
| Actual system transactions | 5, 6, 7, 11 |
| Real-time notifications without refreshing | 6, 7, 8 |
| Registration and email verification | 3 |
| Administrator-created accounts and forced password change | 5, 6 |
| Forgot Password and Reset Password | 11 |
| Actual branded emails received through email | 3, 5, 11 |
| Activity Logs and Audit Trail | 12 |
| Clear, readable, organised; MP4 | Recording settings and editing below |

---

## 4. After recording

- Trim mistakes and join the scenes in order. Add a short title card before each scene
  (for example "Scene 6 – Forced password change").
- Export as **MP4 (H.264), 1920×1080**, and name it with the LMS convention:
  `GroupXX_BreathDx_DemoVideo.mp4`.
- Optionally put the animated promo (`C:\Users\Kian\Videos\BreathDx-Demo-Video.mp4`) at the
  very beginning as an intro.
- Write down the final test-account passwords for the LMS table (Section V). Do not include
  them in the video description or the repository.

---

## 5. Recording guide – what to send to Claude

### 5.1 Where to put the files
Save every clip in this folder on the same computer (create it if it does not exist):

```
C:\Users\Kian\Videos\BreathDx-Recording\raw\
```

Claude reads the files there directly. Videos cannot be attached in the chat.

### 5.2 Set up OBS Studio (computer screen)
1. Download OBS Studio from https://obsproject.com and install it.
2. **Settings → Video**: Base and Output resolution **1920×1080**, FPS **30**.
3. **Settings → Output → Recording**: Recording Path = the `raw` folder above,
   Recording Format = **MP4** (or **Fragmented MP4**), Recording Quality = **High Quality**.
4. **Settings → Audio**: select your microphone only if someone narrates live; otherwise
   disable "Mic/Aux" so there is no background noise.
5. In the **Sources** box (bottom of OBS), click **+ → Display Capture → OK → OK**. OBS now
   records your whole screen. You do not need any other scene or source.
6. Press **Start Recording** / **Stop Recording** for each clip.

**Side-by-side clips (06, 07, 08):** arrange the windows on your screen, not in OBS.
Click the staff Chrome window and press **Windows key + Left arrow** (left half), then click
the scrcpy phone window and press **Windows key + Right arrow** (right half). OBS records
both because it records the whole screen. For all other clips, maximize the one window you
need (**Windows key + Up arrow**).

### 5.3 Show the phone on the computer (scrcpy)
1. Phone: **Settings → About phone → tap "Build number" 7 times**, then
   **Settings → Developer options → USB debugging: On**.
2. Download scrcpy from https://github.com/Genymobile/scrcpy (Windows zip) and unzip it.
3. Connect the phone by USB, allow the "USB debugging" prompt, then run
   `scrcpy.exe --max-size 1080 --stay-awake` from the unzipped folder.
4. The phone appears in a window that OBS can record.

**No scrcpy?** Record the phone with Android's own **Screen recorder** (quick settings) at the
same time as OBS. Before each split-screen scene, say "three, two, one, start" and tap the
screen on "start", so Claude can line up the two recordings.

### 5.4 Film the breath device
During Scene 7, a second person films the device with any phone camera (landscape,
1080p): the button press, the person breathing out 2–3 cm from the sensor, and the device
finishing. Hold still and keep it in focus.

### 5.5 Clip list (one file per scene, use these names)

| File name | Recorded with | What it must show |
|---|---|---|
| `01_intro_website.mp4` | OBS (screen) | Scene 1 + website tour (scroll every section, click User Manual) |
| `02_apk_install.mp4` | scrcpy/phone | Download APK on the phone, install, BreathDx icon on home screen |
| `03_staff_register_verify.mp4` | OBS | Register, blocked login, Gmail verification email, link, login |
| `04_dashboard_tour.mp4` | OBS | Cards, patient status table, review queue, recent readings, bell |
| `05_add_patient_email.mp4` | OBS | Add Patient, green box, patient Gmail with temporary-password email |
| `06_first_login_split.mp4` | OBS, windows side by side | Phone: temp password → "Create your new password" → saved. Staff side: notification appears without refresh |
| `07_scan_split.mp4` | OBS, windows side by side | Start my scan → staff "started a breath scan" → result on phone → staff "New reading" + bell count |
| `07b_device_camera.mp4` | phone camera | The device and the person breathing into it (same scan as clip 07) |
| `08_notifications.mp4` | OBS + phone | Mark read, Mark unread, Unread filter, Mark all as read (staff and patient) |
| `09_patient_app.mp4` | scrcpy/phone | Home, Results, Trend, Tips, notifications, sign out |
| `10_staff_features.mp4` | OBS | Patients (search name/email, chips, Needs attention, sort, details), Readings filters, Trends |
| `11_forgot_reset.mp4` | OBS | Forgot password → email → reset → success → login; reuse link → error; wrong password → error |
| `12_activity_logs.mp4` | OBS | Today's log entries, columns, search and filters |
| `13_closing.mp4` | OBS | Sign out, website, closing line |

If you film the phone separately (no scrcpy), add `_phone` to those file names, for example
`06_first_login_phone.mp4`.

### 5.6 Recording rules (makes editing clean)
- Wait **2 seconds** after pressing Start before you begin, and **2 seconds** after finishing
  before pressing Stop.
- Move the mouse **slowly** and pause on important things (emails, notifications) for
  **3 seconds** so they are readable.
- Keep the same window layout and zoom for all clips.
- **Made a mistake?** Pause 3 seconds, then repeat the step in the same clip – Claude will cut
  out the mistake. If it went badly wrong, stop and record the clip again (overwrite or add
  `_take2`).
- Never refresh the staff page during scenes 6–8: the point is that notifications appear on
  their own.
- Do not show personal accounts, personal emails or real passwords. Only the test accounts.

### 5.7 Audio – choose one
| Option | How | Notes |
|---|---|---|
| **A. Live narration** (recommended) | One member speaks while recording, using the "Say" lines | Most natural; record in a quiet room |
| **B. ElevenLabs voice** | Record without speaking; Claude writes a shorter narration and generates it with the same "Bella" voice | 8,851 free credits left until 8 Jan 2027 – enough for about 8–9 minutes of speech, so long scenes get music only |
| **C. Captions only** | Record without speaking; Claude adds on-screen text and background music | Quickest, but less engaging |

### 5.8 What Claude will do with the clips
1. Check every clip covers its checklist items (and tell you if something is missing).
2. Cut pauses and mistakes, put the clips in order and add a title card per scene.
3. Combine split-screen clips with the phone/device footage when they were filmed separately.
4. Add the narration (option A, B or C) and soft background music.
5. Optionally put the animated promo at the start.
6. Export **MP4, H.264, 1920×1080** named `GroupXX_BreathDx_DemoVideo.mp4`
   (send your group number).

### 5.9 Before you tell Claude "clips are ready"
- [ ] All clips are in `C:\Users\Kian\Videos\BreathDx-Recording\raw\` with the names above
- [ ] Each clip plays and has the right content
- [ ] Emails were shown in a real Gmail inbox (scenes 3, 5, 11)
- [ ] Notifications appeared without refreshing (scenes 6, 7)
- [ ] Audio option chosen (A, B or C)
- [ ] Group number ready
- [ ] Test account passwords written down privately (for the LMS table, not for Claude)
