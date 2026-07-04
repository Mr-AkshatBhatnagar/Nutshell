# Security Operations Console

A unified security operations portal that aggregates EDR (Endpoint Detection & Response) and XDR (Extended Detection & Response) dashboards into a single React-based interface.

## Overview

This console provides security teams with a centralized view of:

- **EDR Dashboard** — Real-time endpoint monitoring, sensor health tracking, detection management, and coverage analysis powered by CrowdStrike data exports.
- **XDR Dashboard** — Incident management, severity trending, ingestion analytics, and classification breakdowns powered by Microsoft Sentinel (Azure Log Analytics).

## Architecture

```
┌─────────────────────────────────────────────┐
│         React Portal (port 3000)            │
│   Landing page with module cards & status   │
└──────────┬──────────────────┬───────────────┘
           │                  │
    ┌──────▼──────┐    ┌─────▼──────┐
    │ EDR Backend │    │ XDR Backend│
    │  (port 3002)│    │ (port 3003)│
    └──────┬──────┘    └─────┬──────┘
           │                  │
    CSV data files     Microsoft Sentinel
                       (Azure Log Analytics)
```

## Getting Started

### Prerequisites

- Node.js 18+ installed
- (For XDR) Azure AD app registration with Log Analytics API access

### Quick Start (Windows)

1. Update `NODEJS_PATH` in `START.bat` to point to your Node.js installation
2. Run `START.bat` — it starts all three services and opens the portal

### Manual Start

```bash
# Install portal dependencies
npm install

# Start EDR backend
cd EDR/backend && npm install && node server.js

# Start XDR backend (configure .env first)
cd XDR/backend && npm install && node server.js

# Start React portal
npm start
```

### Configuration

- **Customer name**: Change the `customer` prop in `src/App.js` to display your organization name
- **EDR data**: Place CrowdStrike host export CSVs in `EDR/data/`
- **XDR credentials**: Configure `XDR/backend/.env` with your Azure AD credentials

## Project Structure

```
├── src/              React portal (landing page)
├── EDR/
│   ├── backend/      Express API serving CSV endpoint data
│   ├── frontend/     Standalone EDR dashboard (Chart.js)
│   └── data/         CrowdStrike CSV exports
├── XDR/
│   ├── backend/      Express API querying Microsoft Sentinel
│   └── frontend/     Standalone XDR dashboard (Chart.js)
└── scripts/          Utility scripts (Sentinel report generation)
```

## Features

- Dark/light theme toggle
- Real-time backend health indicators
- Severity distribution charts and trend analysis
- Endpoint status tracking (Online/Stale/Offline)
- Detection management with filtering
- Ingestion volume monitoring
- MTTR (Mean Time to Resolve) calculations
- Classification breakdown (True Positive, False Positive, Benign)

## Tech Stack

- **Portal**: React 18, CSS-in-JS
- **Dashboards**: Vanilla JS, Chart.js 4
- **Backends**: Express.js, csv-parser, axios
- **Data Sources**: CrowdStrike (CSV), Microsoft Sentinel (KQL via REST API)

## License

MIT
