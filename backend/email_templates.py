"""Branded BreathDx email templates (HTML + plain text).

Table-based, inline-styled layout so it renders consistently in Gmail, Outlook and
phone mail apps. Every value inserted into HTML is escaped.
"""
import os
from html import escape
from typing import Optional, Tuple

BRAND = "#0ba6de"      # logo blue
BRAND_DARK = "#0369a1"  # buttons / links
NAVY = "#1c2637"        # app sidebar / headings
PAGE_BG = "#eef3f8"     # app background


def web_app_url() -> str:
    """Public address of the provider web app, e.g. https://breathdx.up.railway.app/admin"""
    return os.getenv("PUBLIC_WEB_URL", "http://localhost:5173").rstrip("/")


def patient_app_url() -> str:
    return os.getenv("PUBLIC_PATIENT_APP_URL", "https://breathdx-mobile.up.railway.app").rstrip("/")


def logo_url() -> str:
    return os.getenv("EMAIL_LOGO_URL") or f"{web_app_url()}/breathdx-logo.png"


def _layout(preheader: str, heading: str, body_html: str, button: Optional[Tuple[str, str]] = None,
            after_button_html: str = "") -> str:
    button_html = ""
    if button:
        label, url = button
        button_html = f"""
          <tr><td align="center" style="padding:8px 0 24px;">
            <a href="{escape(url, quote=True)}" target="_blank"
               style="display:inline-block;background:{BRAND_DARK};color:#ffffff;text-decoration:none;font-weight:700;
                      font-size:16px;line-height:20px;padding:14px 32px;border-radius:12px;">{escape(label)}</a>
          </td></tr>
          <tr><td style="padding:0 0 20px;font-size:12px;line-height:18px;color:#64748b;">
            Button not working? Copy this link into your browser:<br>
            <a href="{escape(url, quote=True)}" style="color:{BRAND_DARK};word-break:break-all;">{escape(url)}</a>
          </td></tr>"""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>{escape(heading)}</title>
<style>
  @media only screen and (max-width:620px) {{
    .container {{ width:100% !important; }}
    .card {{ padding:28px 20px !important; }}
  }}
</style>
</head>
<body style="margin:0;padding:0;background:{PAGE_BG};font-family:Segoe UI,Helvetica,Arial,sans-serif;color:{NAVY};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">{escape(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{PAGE_BG};">
  <tr><td align="center" style="padding:32px 12px;">
    <table role="presentation" class="container" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;">
      <tr><td style="background:{NAVY};border-radius:20px 20px 0 0;padding:22px 32px;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td style="padding-right:14px;"><img src="{escape(logo_url(), quote=True)}" width="48" height="48" alt="BreathDx logo"
              style="display:block;border:0;border-radius:14px;"></td>
          <td>
            <div style="font-size:22px;font-weight:700;color:#ffffff;line-height:26px;">BreathDx</div>
            <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#bae6fd;">Non-Invasive Diabetes Monitoring</div>
          </td>
        </tr></table>
      </td></tr>
      <tr><td style="height:4px;background:{BRAND};line-height:4px;font-size:0;">&nbsp;</td></tr>
      <tr><td class="card" style="background:#ffffff;padding:36px 40px;border-radius:0 0 20px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="font-size:24px;font-weight:700;line-height:30px;padding-bottom:16px;color:{NAVY};">{escape(heading)}</td></tr>
          <tr><td style="font-size:15px;line-height:24px;color:#334155;padding-bottom:20px;">{body_html}</td></tr>
          {button_html}
          {after_button_html}
          <tr><td style="border-top:1px solid #e2e8f0;padding-top:18px;font-size:12px;line-height:18px;color:#64748b;">
            If you did not expect this email, you can ignore it or contact your healthcare provider.
            BreathDx will never ask for your password by email.
          </td></tr>
        </table>
      </td></tr>
      <tr><td align="center" style="padding:18px 12px;font-size:12px;line-height:18px;color:#64748b;">
        BreathDx &middot; Breath analysis for diabetes health monitoring<br>
        For monitoring purposes only; not a medical diagnosis.
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>"""


def _steps(items) -> str:
    rows = "".join(
        f'<tr><td valign="top" style="padding:4px 10px 4px 0;font-weight:700;color:{BRAND_DARK};">{i}.</td>'
        f'<td style="padding:4px 0;font-size:14px;line-height:22px;color:#334155;">{item}</td></tr>'
        for i, item in enumerate(items, start=1)
    )
    return f'<tr><td style="padding:0 0 22px;"><table role="presentation" cellpadding="0" cellspacing="0">{rows}</table></td></tr>'


def verification_email(name: str, link: str, hours: int):
    subject = "Verify your BreathDx email address"
    html = _layout(
        "Confirm your email to activate your BreathDx provider account.",
        f"Welcome, {name}!",
        "Thank you for registering as a healthcare provider on BreathDx. "
        "Please confirm that this is your email address to activate your account.",
        ("Verify my email", link),
        _steps([
            "Click <b>Verify my email</b> above.",
            "You will see a confirmation page in your browser.",
            "Sign in to the BreathDx provider portal with your email and password.",
        ]) + f'<tr><td style="padding:0 0 20px;font-size:13px;color:#b45309;">This link expires in {hours} hours and can be used once.</td></tr>',
    )
    text = (f"Welcome, {name}!\n\nConfirm your email to activate your BreathDx provider account:\n{link}\n\n"
            f"This link expires in {hours} hours and can be used once.\n\n"
            "If you did not register, you can ignore this email.")
    return subject, html, text


def temporary_credentials_email(name: str, email: str, password: str, provider_name: str, hours: int,
                                reset: bool = False):
    subject = "Your BreathDx password was reset" if reset else "Your BreathDx patient account is ready"
    intro = (f"Your healthcare provider <b>{escape(provider_name)}</b> reset your BreathDx password. "
             "Use the temporary password below to sign in." if reset else
             f"Your healthcare provider <b>{escape(provider_name)}</b> created a BreathDx account for you. "
             "Use the temporary credentials below to sign in to the BreathDx patient app.")
    credentials = f"""
      <tr><td style="padding:0 0 22px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:14px;">
          <tr><td style="padding:16px 20px;">
            <div style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#64748b;">Email</div>
            <div style="font-size:16px;font-weight:700;color:{NAVY};padding-bottom:12px;word-break:break-all;">{escape(email)}</div>
            <div style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#64748b;">Temporary password</div>
            <div style="font-family:Consolas,Menlo,monospace;font-size:20px;font-weight:700;letter-spacing:1px;color:{BRAND_DARK};">{escape(password)}</div>
          </td></tr>
        </table>
      </td></tr>"""
    html = _layout(
        "Your temporary BreathDx sign-in details are inside.",
        f"Hello, {name}",
        intro,
        ("Open the BreathDx app", patient_app_url()),
        credentials + _steps([
            "Open the BreathDx app (Android app or the link above) and choose <b>Login as Patient</b>.",
            "Sign in with the email and temporary password shown above.",
            "You will be asked to create your own new password before you can continue.",
        ]) + f'<tr><td style="padding:0 0 20px;font-size:13px;color:#b45309;">The temporary password expires in {hours} hours '
             'and stops working once you set your new password.</td></tr>',
    )
    text = (f"Hello, {name}\n\n{provider_name} {'reset your BreathDx password' if reset else 'created a BreathDx account for you'}.\n\n"
            f"Email: {email}\nTemporary password: {password}\n\n"
            f"Sign in to the BreathDx patient app ({patient_app_url()}). You must set a new password at first sign-in.\n"
            f"The temporary password expires in {hours} hours.")
    return subject, html, text


def password_reset_email(name: str, link: str, minutes: int):
    subject = "Reset your BreathDx password"
    html = _layout(
        "Use this link to choose a new BreathDx password.",
        "Reset your password",
        f"Hello {escape(name)}, we received a request to reset the password for your BreathDx account. "
        "Click the button below to choose a new password.",
        ("Reset my password", link),
        _steps([
            "Click <b>Reset my password</b> above.",
            "Enter and confirm your new password.",
            "Sign in to BreathDx with your new password.",
        ]) + f'<tr><td style="padding:0 0 20px;font-size:13px;color:#b45309;">This link expires in {minutes} minutes and can be used only once. '
             'If you did not ask for a reset, ignore this email; your password will not change.</td></tr>',
    )
    text = (f"Hello {name},\n\nReset your BreathDx password using this link:\n{link}\n\n"
            f"The link expires in {minutes} minutes and can be used once. "
            "If you did not request this, ignore this email.")
    return subject, html, text


def password_changed_email(name: str):
    subject = "Your BreathDx password was changed"
    html = _layout(
        "Your BreathDx password was just changed.",
        "Password changed",
        f"Hello {escape(name)}, the password for your BreathDx account was changed successfully. "
        "If you made this change, no action is needed.",
        None,
        '<tr><td style="padding:0 0 20px;font-size:14px;line-height:22px;color:#b91c1c;">'
        "If you did not change your password, use <b>Forgot password</b> on the sign-in screen right away "
        "and contact your healthcare provider.</td></tr>",
    )
    text = (f"Hello {name},\n\nYour BreathDx password was changed. If this was not you, use Forgot password "
            "on the sign-in screen immediately and contact your healthcare provider.")
    return subject, html, text
