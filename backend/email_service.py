"""Outgoing email.

Delivery method, chosen from environment variables:
  1. Brevo HTTP API   — BREVO_API_KEY (works on Railway, which blocks SMTP on most plans)
  2. SMTP             — SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD (handy locally)
  3. Console          — neither configured: the email is printed to the server log (development only;
                        the hosted app sets EMAIL_CONSOLE_SHOW_CONTENT=0 so secrets never reach its logs)

Sender: EMAIL_FROM_ADDRESS (must be a sender verified in Brevo) and EMAIL_FROM_NAME.
"""
import json
import logging
import os
import smtplib
import ssl
import urllib.error
import urllib.request
from email.message import EmailMessage

logger = logging.getLogger(__name__)

BREVO_URL = "https://api.brevo.com/v3/smtp/email"
TIMEOUT_SECONDS = 15


def _sender():
    return (os.getenv("EMAIL_FROM_NAME", "BreathDx"),
            os.getenv("EMAIL_FROM_ADDRESS", "no-reply@breathdx.local"))


def delivery_method() -> str:
    if os.getenv("BREVO_API_KEY"):
        return "brevo"
    if os.getenv("SMTP_HOST"):
        return "smtp"
    return "console"


def _send_brevo(to: str, subject: str, html: str, text: str):
    name, address = _sender()
    body = json.dumps({
        "sender": {"name": name, "email": address},
        "to": [{"email": to}],
        "subject": subject,
        "htmlContent": html,
        "textContent": text,
    }).encode()
    request = urllib.request.Request(BREVO_URL, data=body, method="POST", headers={
        "api-key": os.environ["BREVO_API_KEY"],
        "Content-Type": "application/json",
        "Accept": "application/json",
    })
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            if response.status >= 300:
                raise RuntimeError(f"Brevo returned HTTP {response.status}")
    except urllib.error.HTTPError as exc:
        # Brevo explains problems (e.g. unverified sender) in the body; never log the key.
        detail = exc.read().decode(errors="replace")[:300]
        raise RuntimeError(f"Brevo returned HTTP {exc.code}: {detail}") from None


def _send_smtp(to: str, subject: str, html: str, text: str):
    name, address = _sender()
    message = EmailMessage()
    message["From"] = f"{name} <{address}>"
    message["To"] = to
    message["Subject"] = subject
    message.set_content(text)
    message.add_alternative(html, subtype="html")
    host = os.environ["SMTP_HOST"]
    port = int(os.getenv("SMTP_PORT", "587"))
    context = ssl.create_default_context()
    if port == 465:
        server = smtplib.SMTP_SSL(host, port, timeout=TIMEOUT_SECONDS, context=context)
    else:
        server = smtplib.SMTP(host, port, timeout=TIMEOUT_SECONDS)
        server.starttls(context=context)
    with server:
        if os.getenv("SMTP_USERNAME"):
            server.login(os.environ["SMTP_USERNAME"], os.getenv("SMTP_PASSWORD", ""))
        server.send_message(message)


def send_email(to: str, subject: str, html: str, text: str) -> bool:
    """Send one email. Returns True on success; failures are logged, never raised."""
    method = delivery_method()
    try:
        if method == "brevo":
            _send_brevo(to, subject, html, text)
        elif method == "smtp":
            _send_smtp(to, subject, html, text)
        elif os.getenv("EMAIL_CONSOLE_SHOW_CONTENT", "1") == "1":
            logger.warning("EMAIL (console mode, not delivered) to=%s subject=%s\n%s", to, subject, text)
        else:
            # Hosted without an email service: never write links or passwords to the logs.
            logger.error("Email to %s NOT delivered: configure BREVO_API_KEY or SMTP_HOST.", to)
            return False
        return True
    except Exception as exc:
        logger.error("Email to %s failed via %s: %s", to, method, exc)
        return False
