#!/usr/bin/env python3
"""Upload the one-pager DOCX to Google Drive as a native Google Doc.

Setup:
1. Create a Google Cloud project and enable the Google Drive API:
   https://console.cloud.google.com/apis/library/drive.googleapis.com
2. Configure the OAuth consent screen (External; add yourself as a test user).
3. Create OAuth client credentials of type "Desktop app" and download the JSON.
4. Save it as scripts/google-client-secret.json (gitignored).
5. Install dependencies:
   pip install google-api-python-client google-auth-oauthlib google-auth-httplib2
6. Run:
   python scripts/upload_to_google_doc.py

The first run opens a browser for consent. The resulting token is cached in
scripts/google-token.json. The DOCX is converted to a native Google Doc.
"""
from pathlib import Path

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

SCOPES = ["https://www.googleapis.com/auth/drive.file"]
ROOT = Path(__file__).resolve().parent
CLIENT_SECRET = ROOT / "google-client-secret.json"
TOKEN_FILE = ROOT / "google-token.json"
DOCX = ROOT.parent / "docs" / "ergo-agent-benchmark-one-pager.docx"


def credentials():
    creds = None
    if TOKEN_FILE.exists():
        creds = Credentials.from_authorized_user_file(TOKEN_FILE, SCOPES)
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            if not CLIENT_SECRET.exists():
                raise SystemExit(
                    f"Missing {CLIENT_SECRET}. Download an OAuth Desktop client "
                    "from Google Cloud Console and save it there."
                )
            flow = InstalledAppFlow.from_client_secrets_file(CLIENT_SECRET, SCOPES)
            creds = flow.run_local_server(port=0)
        TOKEN_FILE.write_text(creds.to_json())
    return creds


def main():
    service = build("drive", "v3", credentials=credentials())
    metadata = {
        "name": "Ergo 1.0 vs GPT-6.2 Sol vs Claude Sonnet 5.5 — 81 Coding-Agent Attempts",
        "mimeType": "application/vnd.google-apps.document",
    }
    media = MediaFileUpload(
        DOCX,
        mimetype="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        resumable=True,
    )
    file = (
        service.files()
        .create(body=metadata, media_body=media, fields="id,webViewLink")
        .execute()
    )
    print(f"Created Google Doc: {file['webViewLink']}")


if __name__ == "__main__":
    main()
