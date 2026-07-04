"""
Sentinel Reports Generator
===========================
Queries Microsoft Sentinel (Azure Log Analytics) and generates
incident summary reports (CSV/JSON).

Requirements:
    pip install requests pandas

Configuration:
    Set the environment variables below or replace placeholders with your
    Azure AD app registration credentials.
"""

import os
import sys
import json
import requests
import datetime

# ─── Configuration ────────────────────────────────────────────────────────────
TENANT_ID = os.environ.get("SENTINEL_TENANT_ID", "YOUR_AZURE_TENANT_ID")
CLIENT_ID = os.environ.get("SENTINEL_CLIENT_ID", "YOUR_APP_CLIENT_ID")
CLIENT_SECRET = os.environ.get("SENTINEL_CLIENT_SECRET", "YOUR_APP_CLIENT_SECRET")
WORKSPACE_ID = os.environ.get("SENTINEL_WORKSPACE_ID", "YOUR_WORKSPACE_ID")

TOKEN_URL = f"https://login.microsoftonline.com/{TENANT_ID}/oauth2/v2.0/token"
QUERY_URL = f"https://api.loganalytics.io/v1/workspaces/{WORKSPACE_ID}/query"
SCOPE = "https://api.loganalytics.io/.default"


# ─── Auth ─────────────────────────────────────────────────────────────────────
def get_access_token():
    """Obtain an OAuth2 access token using client credentials."""
    payload = {
        "grant_type": "client_credentials",
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET,
        "scope": SCOPE,
    }
    resp = requests.post(TOKEN_URL, data=payload, timeout=30)
    resp.raise_for_status()
    return resp.json()["access_token"]


# ─── Query ────────────────────────────────────────────────────────────────────
def run_kql(kql: str, token: str) -> list[dict]:
    """Execute a KQL query and return rows as list of dicts."""
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    resp = requests.post(QUERY_URL, json={"query": kql}, headers=headers, timeout=120)
    resp.raise_for_status()
    tables = resp.json().get("tables", [])
    if not tables:
        return []
    cols = [c["name"] for c in tables[0]["columns"]]
    return [dict(zip(cols, row)) for row in tables[0]["rows"]]


# ─── Reports ──────────────────────────────────────────────────────────────────
def incident_summary(days: int = 30) -> list[dict]:
    """Get incident summary for the last N days."""
    kql = f"""SecurityIncident
| summarize LatestEntry = arg_max(TimeGenerated, *) by IncidentNumber
| where CreatedTime > ago({days}d)
| project IncidentNumber, Title, Severity, Status, Classification,
          CreatedTime, ClosedTime, Owner, ProviderName
| sort by CreatedTime desc"""
    token = get_access_token()
    return run_kql(kql, token)


def severity_breakdown(days: int = 30) -> dict:
    """Count incidents by severity for the last N days."""
    incidents = incident_summary(days)
    counts = {}
    for inc in incidents:
        sev = (inc.get("Severity") or "Unknown").strip()
        counts[sev] = counts.get(sev, 0) + 1
    return counts


def save_report(data: list[dict], filename: str):
    """Save report data to a JSON file."""
    with open(filename, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, default=str)
    print(f"Report saved: {filename} ({len(data)} records)")


# ─── Main ─────────────────────────────────────────────────────────────────────
def main():
    days = int(sys.argv[1]) if len(sys.argv) > 1 else 30
    print(f"Generating Sentinel incident report (last {days} days)...")
    print(f"  Workspace: {WORKSPACE_ID}")
    print()

    try:
        incidents = incident_summary(days)
        print(f"  Total incidents: {len(incidents)}")

        breakdown = severity_breakdown(days)
        print(f"  Severity breakdown: {breakdown}")

        timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
        filename = f"sentinel_report_{timestamp}.json"
        save_report(incidents, filename)

    except requests.exceptions.HTTPError as e:
        print(f"  ERROR: API request failed: {e}")
        print("  Check your credentials and workspace ID.")
        sys.exit(1)
    except Exception as e:
        print(f"  ERROR: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
