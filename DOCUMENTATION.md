# PDF Ghar — Project Documentation

> **Version:** 1.0.0
> **Live URL:** [https://pdfghar.in](https://pdfghar.in)
> **Last Updated:** April 2026

---

## Table of Contents

1. [Overview](#1-overview)
2. [Architecture](#2-architecture)
3. [Tech Stack](#3-tech-stack)
4. [Project Structure](#4-project-structure)
5. [Tools Reference](#5-tools-reference)
6. [Frontend](#6-frontend)
7. [Backend API](#7-backend-api)
8. [Database](#8-database)
9. [File Lifecycle & Cleanup](#9-file-lifecycle--cleanup)
10. [Environment Variables](#10-environment-variables)
11. [Local Development](#11-local-development)
12. [Deployment](#12-deployment)
13. [API Reference](#13-api-reference)
14. [Security](#14-security)

---

## 1. Overview

PDF Ghar is a free online PDF toolkit that provides 16 tools for working with PDF files. Tools are split into two categories:

- **Client-side tools** — run entirely in the user's browser using JavaScript PDF libraries. No files leave the device.
- **Server-side tools** — upload files to a self-hosted API for processing with LibreOffice and Python, then return the result.

The application is a single-page app (SPA) built with React and deployed on AWS Amplify. The conversion API runs on AWS Lightsail via Docker.

---

## 2. Architecture

```
┌─────────────────────────────────────────────────────────┐
│                      User's Browser                      │
│                                                          │
│  ┌─────────────┐  ┌──────────────┐  ┌────────────────┐  │
│  │  pdf-lib     │  │  pdfjs-dist  │  │  React SPA     │  │
│  │  (merge,     │  │  (render,    │  │  (UI, routing,  │  │
│  │   rotate,    │  │   preview,   │  │   file upload)  │  │
│  │   watermark, │  │   pdf→jpg)   │  │                │  │
│  │   unlock)    │  │              │  │                │  │
│  └─────────────┘  └──────────────┘  └───────┬────────┘  │
│                                              │           │
└──────────────────────────────────────────────┼───────────┘
                                               │ HTTPS
                                               ▼
┌──────────────────────────────────────────────────────────┐
│                   AWS Amplify (Frontend)                   │
│                   https://pdfghar.in                       │
└──────────────────────────────────────────────┬───────────┘
                                               │ HTTPS
                                               ▼
┌──────────────────────────────────────────────────────────┐
│              AWS Lightsail (Docker Stack)                  │
│              https://api.pdfghar.in                        │
│                                                           │
│  ┌─────────┐  ┌──────────────────┐  ┌─────────────────┐  │
│  │  Nginx   │  │  Node.js API     │  │  Python API     │  │
│  │  (SSL,   │──│  (LibreOffice,   │──│  (pdf2docx,     │  │
│  │  proxy)  │  │   Ghostscript,   │  │   pdfplumber,   │  │
│  │  :443    │  │   job queue)     │  │   pdf2image,    │  │
│  └─────────┘  │  :3000           │  │   python-pptx)  │  │
│               └──────────────────┘  │  :3001          │  │
│                        │            └─────────────────┘  │
│                        ▼                                  │
│               ┌──────────────┐                            │
│               │    Redis     │                            │
│               │  (job queue) │                            │
│               └──────────────┘                            │
└──────────────────────────────────────────────────────────┘
                        │
                        ▼
┌──────────────────────────────────────────────────────────┐
│                     Supabase                              │
│  ┌────────────────┐  ┌─────────────────────────────────┐  │
│  │  PostgreSQL DB  │  │  Storage (pdf-files bucket)     │  │
│  │  - jobs         │  │  - uploaded files               │  │
│  │  - file_uploads │  │  - processed outputs            │  │
│  │  - issues       │  │                                 │  │
│  └────────────────┘  └─────────────────────────────────┘  │
└──────────────────────────────────────────────────────────┘
```

---

## 3. Tech Stack

### Frontend


| Technology     | Version | Purpose                                                         |
| -------------- | ------- | --------------------------------------------------------------- |
| React          | 18.3    | UI framework                                                    |
| TypeScript     | 5.8     | Type safety                                                     |
| Vite           | 7.x     | Build tool and dev server                                       |
| Tailwind CSS   | 3.4     | Utility-first CSS                                               |
| shadcn/ui      | —       | UI component library (Radix UI primitives)                      |
| React Router   | 6.30    | Client-side routing                                             |
| React Query    | 5.x     | Server state management                                         |
| pdf-lib        | 1.17    | Client-side PDF manipulation (merge, rotate, watermark, unlock) |
| pdfjs-dist     | 5.4     | PDF rendering and page extraction (previews, PDF→JPG)           |
| react-dropzone | 14.3    | Drag-and-drop file upload                                       |
| Lucide React   | 0.462   | Icon library                                                    |


### Backend


| Technology  | Version  | Purpose                              |
| ----------- | -------- | ------------------------------------ |
| Node.js     | 20.x     | API server runtime                   |
| Express     | —        | HTTP framework                       |
| LibreOffice | Headless | Document conversion (Office↔PDF)     |
| Ghostscript | —        | PDF compression                      |
| BullMQ      | —        | Redis-backed job queue               |
| Python      | 3.11     | PDF→Office conversion service        |
| Flask       | 3.0      | Python HTTP framework                |
| pdf2docx    | 0.5.8    | PDF to Word conversion               |
| pdfplumber  | 0.11     | PDF table/text extraction            |
| openpyxl    | 3.1.5    | Excel file generation                |
| python-pptx | 0.6.23   | PowerPoint file generation           |
| pdf2image   | 1.17     | PDF page rasterization (via Poppler) |


### Infrastructure


| Service       | Purpose                            |
| ------------- | ---------------------------------- |
| AWS Amplify   | Frontend hosting, CI/CD            |
| AWS Lightsail | Backend API hosting (Docker)       |
| AWS Route 53  | DNS management                     |
| Supabase      | PostgreSQL database + file storage |
| Redis         | Job queue for backend processing   |
| Let's Encrypt | SSL certificates for API           |


---

## 4. Project Structure

```
pdf-ghar/
├── public/                          # Static assets
│   ├── Logo.png                     # App logo (favicon, OG image)
│   ├── brand-logo.png               # Header logo
│   ├── robots.txt                   # SEO crawl directives
│   └── sitemap.xml                  # XML sitemap for search engines
│
├── src/
│   ├── main.tsx                     # App entry point
│   ├── App.tsx                      # Root component, routing, providers
│   ├── index.css                    # Global styles, Tailwind imports
│   ├── vite-env.d.ts                # Vite type declarations
│   │
│   ├── pages/                       # Route-level page components
│   │   ├── Index.tsx                # Homepage with tool grid
│   │   ├── About.tsx                # About page
│   │   ├── Admin.tsx                # Admin login page
│   │   ├── NotFound.tsx             # 404 page
│   │   ├── ConversionTool.tsx       # Shared conversion component
│   │   ├── MergePDF.tsx             # Merge PDFs (client-side)
│   │   ├── SplitPDF.tsx             # Split PDF (API)
│   │   ├── CompressPDF.tsx          # Compress PDF (API)
│   │   ├── RotatePDF.tsx            # Rotate PDF (client-side)
│   │   ├── WatermarkPDF.tsx         # Add watermark (client-side)
│   │   ├── UnlockPDF.tsx            # Remove encryption (client-side)
│   │   ├── PDFToJPG.tsx             # PDF to JPG (client-side render)
│   │   ├── JPGToPDF.tsx             # JPG to PDF (client-side embed)
│   │   ├── WordToPDF.tsx            # Word to PDF (API)
│   │   ├── PDFToWord.tsx            # PDF to Word (API + Python)
│   │   ├── PPTToPDF.tsx             # PowerPoint to PDF (API)
│   │   ├── PDFToPPT.tsx             # PDF to PowerPoint (API + Python)
│   │   ├── ExcelToPDF.tsx           # Excel to PDF (API)
│   │   ├── PDFToExcel.tsx           # PDF to Excel (API + Python)
│   │   ├── HTMLToPDF.tsx            # HTML to PDF (API)
│   │   └── PDFToPDFA.tsx            # PDF to PDF/A (API)
│   │
│   ├── components/
│   │   ├── Header.tsx               # Navigation bar with mega menu
│   │   ├── Hero.tsx                 # Homepage hero section
│   │   ├── ToolCard.tsx             # Tool card component
│   │   ├── ConversionLoadingOverlay.tsx  # Progress overlay during conversion
│   │   ├── AdminDashboard.tsx       # Admin panel (jobs, files, stats)
│   │   ├── FileExpirationTest.tsx   # Admin file expiration tester
│   │   └── ui/                      # shadcn/ui primitives
│   │       ├── button.tsx
│   │       ├── card.tsx
│   │       ├── input.tsx
│   │       ├── label.tsx
│   │       ├── badge.tsx
│   │       ├── toast.tsx
│   │       ├── toaster.tsx
│   │       ├── tooltip.tsx
│   │       └── sonner.tsx
│   │
│   ├── hooks/
│   │   └── use-toast.ts             # Toast notification hook
│   │
│   └── lib/
│       ├── utils.ts                 # cn() class merge utility
│       ├── supabase.ts              # Supabase client + type interfaces
│       ├── databaseService.ts       # Database operations (CRUD for jobs, files)
│       ├── pdfOperations.ts         # Client-side PDF operations (merge, rotate, etc.)
│       ├── conversionUtils.ts       # JPG↔PDF conversion utilities
│       ├── libreofficeApi.ts        # LibreOffice API client
│       ├── cleanupService.ts        # Automatic storage cleanup service
│       └── fileExpirationService.ts # File auto-deletion after 1 minute
│
├── libreoffice-api/                 # Backend API (Docker)
│   ├── server.js                    # Express API server
│   ├── Dockerfile                   # Node + LibreOffice + Ghostscript image
│   ├── package.json                 # Node dependencies
│   ├── nginx.conf                   # Nginx reverse proxy (SSL termination)
│   ├── docker-compose.yml           # Multi-service orchestration
│   └── python-service/
│       ├── app.py                   # Flask API for PDF→Office conversions
│       ├── Dockerfile               # Python + Poppler + Tesseract image
│       └── requirements.txt         # Python dependencies
│
├── supabase/
│   └── setup.sql                    # Database schema, RLS policies, indexes
│
├── index.html                       # HTML entry point (SEO, schema markup, GTM)
├── amplify.yml                      # AWS Amplify build configuration
├── vite.config.ts                   # Vite configuration
├── tailwind.config.ts               # Tailwind CSS configuration
├── tsconfig.json                    # TypeScript configuration
├── package.json                     # Frontend dependencies
└── .gitignore                       # Git ignore rules
```

---

## 5. Tools Reference

### Client-Side Tools (No Server Required)


| Tool              | Route            | Library    | Input            | Output                | Description                                                                                  |
| ----------------- | ---------------- | ---------- | ---------------- | --------------------- | -------------------------------------------------------------------------------------------- |
| **Merge PDF**     | `/merge-pdf`     | pdf-lib    | 2+ PDF files     | `merged.pdf`          | Combines multiple PDFs into a single document in the order selected.                         |
| **Rotate PDF**    | `/rotate-pdf`    | pdf-lib    | 1 PDF            | `*_rotated.pdf`       | Rotates all pages by 90° left or right. Live preview with thumbnail.                         |
| **Watermark PDF** | `/watermark-pdf` | pdf-lib    | 1 PDF            | `*_watermarked.pdf`   | Adds text watermark with customizable font, size, color, opacity, position, and mosaic mode. |
| **Unlock PDF**    | `/unlock-pdf`    | pdf-lib    | 1 PDF            | `*_unlocked.pdf`      | Removes restrictions by re-embedding pages into a new document with `ignoreEncryption`.      |
| **PDF to JPG**    | `/pdf-to-jpg`    | pdfjs-dist | 1 PDF            | Multiple `.jpg` files | Renders each page to canvas at 2x scale, exports as JPEG (quality 0.95).                     |
| **JPG to PDF**    | `/jpg-to-pdf`    | pdf-lib    | 1+ JPG/PNG files | `converted.pdf`       | Embeds images into PDF pages sized to match image dimensions.                                |


### Server-Side Tools (LibreOffice API Required)


| Tool             | Route           | Backend Route               | Python? | Description                                                        |
| ---------------- | --------------- | --------------------------- | ------- | ------------------------------------------------------------------ |
| **Split PDF**    | `/split-pdf`    | `POST /split-pdf`           | No      | Splits by custom ranges or fixed page count. Returns PDF or ZIP.   |
| **Compress PDF** | `/compress-pdf` | `POST /compress-pdf`        | No      | Ghostscript compression with 3 levels: extreme, recommended, less. |
| **Word → PDF**   | `/word-to-pdf`  | `POST /convert/docx-to-pdf` | No      | LibreOffice headless conversion.                                   |
| **PDF → Word**   | `/pdf-to-word`  | `POST /convert/pdf-to-docx` | Yes     | pdf2docx library via Python service.                               |
| **PPT → PDF**    | `/ppt-to-pdf`   | `POST /convert/pptx-to-pdf` | No      | LibreOffice headless conversion.                                   |
| **PDF → PPT**    | `/pdf-to-ppt`   | `POST /convert/pdf-to-pptx` | Yes     | pdf2image + python-pptx via Python service.                        |
| **Excel → PDF**  | `/excel-to-pdf` | `POST /convert/xlsx-to-pdf` | No      | LibreOffice headless conversion.                                   |
| **PDF → Excel**  | `/pdf-to-excel` | `POST /convert/pdf-to-xlsx` | Yes     | pdfplumber + openpyxl via Python service.                          |
| **HTML → PDF**   | `/html-to-pdf`  | `POST /convert/html-to-pdf` | No      | LibreOffice headless conversion.                                   |
| **PDF → PDF/A**  | `/pdf-to-pdfa`  | `POST /convert/pdf-to-pdfa` | No      | LibreOffice headless with PDF/A output filter.                     |


---

## 6. Frontend

### Routing

All routes are lazy-loaded using `React.lazy()` with a `Suspense` fallback spinner. This splits the bundle so each page loads on demand.


| Route            | Component      | Description                                 |
| ---------------- | -------------- | ------------------------------------------- |
| `/`              | `Index`        | Homepage with tool grid and category filter |
| `/merge-pdf`     | `MergePDF`     | Merge tool                                  |
| `/split-pdf`     | `SplitPDF`     | Split tool with page thumbnails             |
| `/compress-pdf`  | `CompressPDF`  | Compression with level selector             |
| `/rotate-pdf`    | `RotatePDF`    | Rotation with live preview                  |
| `/watermark-pdf` | `WatermarkPDF` | Watermark editor with per-page preview      |
| `/unlock-pdf`    | `UnlockPDF`    | Unlock/decryption tool                      |
| `/pdf-to-jpg`    | `PDFToJPG`     | PDF to image conversion                     |
| `/jpg-to-pdf`    | `JPGToPDF`     | Image to PDF conversion                     |
| `/word-to-pdf`   | `WordToPDF`    | Word to PDF (via API)                       |
| `/pdf-to-word`   | `PDFToWord`    | PDF to Word (via API)                       |
| `/ppt-to-pdf`    | `PPTToPDF`     | PowerPoint to PDF (via API)                 |
| `/pdf-to-ppt`    | `PDFToPPT`     | PDF to PowerPoint (via API)                 |
| `/excel-to-pdf`  | `ExcelToPDF`   | Excel to PDF (via API)                      |
| `/pdf-to-excel`  | `PDFToExcel`   | PDF to Excel (via API)                      |
| `/html-to-pdf`   | `HTMLToPDF`    | HTML to PDF (via API)                       |
| `/pdf-to-pdfa`   | `PDFToPDFA`    | PDF to PDF/A (via API)                      |
| `/about`         | `About`        | About page                                  |
| `/admin`         | `Admin`        | Admin dashboard (password-protected)        |
| `*`              | `NotFound`     | 404 catch-all                               |


### Shared Components

`**ConversionTool.tsx`** — Reused by all API-based conversion pages. Handles:

- File drag-and-drop upload
- Supabase job creation and tracking
- Calling LibreOffice API or client-side PDF operations
- Progress overlay
- File download
- Error handling with toast notifications

`**Header.tsx**` — Responsive navigation with:

- Mega dropdown menu organized by category (Organize, Convert From PDF, Convert To PDF, More Tools)
- Mobile hamburger menu
- "Report Issue" modal that saves to Supabase `reported_issues` table

`**AdminDashboard.tsx**` — Full admin panel with:

- Real-time job monitoring via Supabase subscriptions
- File management (view, download, delete)
- Storage statistics and cleanup controls
- Database health check
- Issue tracker

### Client-Side PDF Processing

`**pdfOperations.ts**` provides these functions:


| Function                                  | Description                                                                                        |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `mergePDFs(files)`                        | Loads all PDFs with pdf-lib, copies pages sequentially into a new document                         |
| `splitPDF(file)`                          | Creates one PDF per page using pdf-lib `copyPages`                                                 |
| `rotatePDF(file, degrees)`                | Adds rotation angle to each page's existing rotation                                               |
| `compressPDF(file)`                       | Re-saves with `useObjectStreams: true` for basic compression                                       |
| `watermarkPDF(file, config)`              | Draws text on every page with configurable font, size, color, opacity, position, or mosaic pattern |
| `unlockPDF(file)`                         | Loads with `ignoreEncryption: true`, copies all pages to a clean document                          |
| `executePdfOperation(op, files, options)` | Dispatcher that routes to the correct function above                                               |


`**conversionUtils.ts**` provides:


| Function                                 | Description                                                             |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| `convertPDFToJPG(file)`                  | Renders each page via pdfjs-dist canvas at 2x scale, returns JPEG blobs |
| `convertJPGToPDF(files)`                 | Embeds JPG/PNG images into pdf-lib pages                                |
| `downloadFile(blob, name)`               | Triggers browser download via object URL                                |
| `downloadMultipleFiles(blobs, baseName)` | Downloads each blob as a separate file                                  |


---

## 7. Backend API

### Docker Services

The backend runs as 4 Docker containers orchestrated by `docker-compose.yml`:


| Service             | Image                                         | Port            | Resources           | Purpose                        |
| ------------------- | --------------------------------------------- | --------------- | ------------------- | ------------------------------ |
| **nginx**           | `nginx:alpine`                                | 80, 443         | —                   | SSL termination, reverse proxy |
| **libreoffice-api** | Custom (Ubuntu 24.04 + LibreOffice + Node 20) | 3000 (internal) | 1.5 CPU, 1536MB RAM | Main API server                |
| **python-api**      | Custom (Python 3.11 + Poppler + Tesseract)    | 3001 (internal) | 1.0 CPU, 1024MB RAM | PDF→Office conversion          |
| **redis**           | `redis:7-alpine`                              | 6379 (internal) | —                   | Job queue (BullMQ)             |


### Node.js API (`server.js`)

**Authentication:** All routes except `GET /health` require the `x-api-key` header matching the server's `API_KEY`.

**Rate Limiting:**

- Global: 500 requests per 15 minutes
- Heavy routes (`/convert`, `/compress-pdf`, `/split-pdf`): 80 requests per 15 minutes

**File Upload:** Multer disk storage, max 25MB per file.

### Python API (`app.py`)

Handles PDF→Office conversions that LibreOffice cannot do well:


| Route                       | Library                 | Output  |
| --------------------------- | ----------------------- | ------- |
| `POST /convert/pdf-to-docx` | pdf2docx                | `.docx` |
| `POST /convert/pdf-to-xlsx` | pdfplumber + openpyxl   | `.xlsx` |
| `POST /convert/pdf-to-pptx` | pdf2image + python-pptx | `.pptx` |


---

## 8. Database

### Supabase PostgreSQL Schema

#### `file_processing_jobs`

Tracks every conversion job from creation to completion.


| Column               | Type        | Description                                     |
| -------------------- | ----------- | ----------------------------------------------- |
| `id`                 | UUID (PK)   | Auto-generated                                  |
| `job_type`           | TEXT        | e.g. `docx-to-pdf`, `merge`, `compress`         |
| `status`             | TEXT        | `pending`, `completed`, `failed`                |
| `input_files`        | JSONB       | Array of `{ name, path, size, mimeType }`       |
| `output_files`       | JSONB       | Array of `{ name, path, size, mimeType, Url? }` |
| `parameters`         | JSONB       | Tool-specific options                           |
| `error_message`      | TEXT        | Error details if failed                         |
| `processing_time_ms` | INTEGER     | Time taken to process                           |
| `created_at`         | TIMESTAMPTZ | Job creation time                               |
| `updated_at`         | TIMESTAMPTZ | Last status update                              |


**Indexes:** `status`, `created_at`

#### `file_uploads`

Records every file stored in Supabase Storage for tracking and cleanup.


| Column              | Type        | Description                      |
| ------------------- | ----------- | -------------------------------- |
| `id`                | UUID (PK)   | Auto-generated                   |
| `file_name`         | TEXT        | Original filename                |
| `file_path`         | TEXT        | Path in `pdf-files` bucket       |
| `file_size`         | BIGINT      | Size in bytes                    |
| `mime_type`         | TEXT        | MIME type                        |
| `tool_used`         | TEXT        | Which tool created this file     |
| `conversion_status` | TEXT        | `pending`, `completed`, `failed` |
| `download_url`      | TEXT        | Signed download URL              |
| `expires_at`        | TIMESTAMPTZ | When the file expires            |
| `created_at`        | TIMESTAMPTZ | Upload time                      |


**Indexes:** `created_at`

#### `reported_issues`

User-submitted bug reports from the "Report Issue" button.


| Column       | Type        | Description                              |
| ------------ | ----------- | ---------------------------------------- |
| `id`         | UUID (PK)   | Auto-generated                           |
| `message`    | TEXT        | Issue description                        |
| `email`      | TEXT        | Reporter's email (optional)              |
| `page_path`  | TEXT        | URL path where issue was reported        |
| `image_path` | TEXT        | Screenshot path in `issue-images` bucket |
| `status`     | TEXT        | `open` or `resolved`                     |
| `created_at` | TIMESTAMPTZ | Report time                              |
| `updated_at` | TIMESTAMPTZ | Last status change                       |


**Indexes:** `created_at`, `status`

### Storage Buckets


| Bucket         | Visibility | Purpose                                   |
| -------------- | ---------- | ----------------------------------------- |
| `pdf-files`    | Private    | Uploaded and processed PDF/document files |
| `issue-images` | Private    | Screenshots attached to bug reports       |


Row-Level Security (RLS) is enabled on all tables with open policies for the `anon` role (insert, select, update, delete).

---

## 9. File Lifecycle & Cleanup

Files go through a defined lifecycle to manage storage on Supabase's free plan (1GB limit):

```
Upload → Process → Download Available → Auto-Delete (1 minute)
```

### Automatic Cleanup Services

Two services run in the browser when any user has the app open:

`**fileExpirationService**` (runs every 60 seconds):

- Deletes files from Supabase Storage and DB where `created_at` is older than 1 minute
- Ensures no files persist longer than necessary

`**cleanupService**` (runs every 30 minutes):

- Monitors storage usage against the 1GB limit
- If usage > 60%: deletes files older than 1 day
- If usage > 80%: aggressive cleanup (files older than 1 hour)
- If usage > 90%: emergency cleanup triggered

### Manual Cleanup (Admin Dashboard)

The admin can trigger cleanup manually with three strategies:


| Strategy     | Deletes files older than |
| ------------ | ------------------------ |
| Conservative | 7 days                   |
| Moderate     | 1 day                    |
| Aggressive   | 1 hour                   |


Emergency cleanup deletes everything older than 30 minutes.

---

## 10. Environment Variables

### Frontend (`.env`)


| Variable                   | Required      | Description                                              |
| -------------------------- | ------------- | -------------------------------------------------------- |
| `VITE_SUPABASE_URL`        | Yes           | Supabase project URL                                     |
| `VITE_SUPABASE_ANON_KEY`   | Yes           | Supabase anonymous API key                               |
| `VITE_LIBREOFFICE_API_URL` | For API tools | LibreOffice API base URL (e.g. `https://api.pdfghar.in`) |
| `VITE_LIBREOFFICE_API_KEY` | For API tools | API authentication key                                   |
| `VITE_ADMIN_PASSWORD`      | For admin     | Password to access `/admin` dashboard                    |


> Client-side tools (Merge, Rotate, Watermark, Unlock) work without any environment variables. Supabase is required for the app to start. API tools require the LibreOffice API variables.

### Backend (`libreoffice-api/.env`)


| Variable                | Default                      | Description                                      |
| ----------------------- | ---------------------------- | ------------------------------------------------ |
| `API_KEY`               | —                            | Must match frontend's `VITE_LIBREOFFICE_API_KEY` |
| `ALLOWED_ORIGINS`       | `https://pdfghar.in,...`     | CORS allowed origins (comma-separated)           |
| `PYTHON_API_URL`        | `http://python-api:3001`     | Python service URL (Docker internal)             |
| `REDIS_PASSWORD`        | `change-this-redis-password` | Redis authentication password                    |
| `PORT`                  | `3000`                       | API server port                                  |
| `GLOBAL_RATE_LIMIT_MAX` | `500`                        | Max requests per 15 min window                   |
| `HEAVY_RATE_LIMIT_MAX`  | `80`                         | Max heavy conversion requests per 15 min         |
| `QUEUE_CONCURRENCY`     | `2`                          | BullMQ worker concurrency                        |


---

## 11. Local Development

### Prerequisites

- Node.js 18+
- npm

### Quick Start

```bash
git clone https://github.com/your-username/we-love-pdf.git
cd we-love-pdf
npm install
```

Create `.env` in the project root with your Supabase credentials (see section 10).

```bash
npm run dev
```

The app runs at `http://localhost:8080`. Client-side tools work immediately. API tools require the backend Docker stack.

### Running the Backend Locally

```bash
cd libreoffice-api
cp .env.example .env    # Edit with your API key
docker compose up -d
```

This starts all 4 services. The API is available at `http://localhost:80`.

### Available Scripts


| Command             | Description                                |
| ------------------- | ------------------------------------------ |
| `npm run dev`       | Start Vite dev server with HMR (port 8080) |
| `npm run build`     | Production build to `dist/`                |
| `npm run preview`   | Preview production build locally           |
| `npm run lint`      | Run ESLint                                 |
| `npm run build:dev` | Development mode build                     |


---

## 12. Deployment

### Frontend — AWS Amplify

1. **Connect repo** — In AWS Amplify Console, create a new app and connect your GitHub repository.
2. **Build settings** — Amplify auto-detects `amplify.yml`:
  - Installs Node 18 via nvm
  - Runs `npm ci` then `npm run build`
  - Serves from `dist/`
3. **Environment variables** — Add all `VITE_`* variables in App Settings → Environment Variables.
4. **SPA rewrite rule** — In Hosting → Rewrites and Redirects, add:
  - Source: `/<*>`
  - Target: `/index.html`
  - Type: `404 (Rewrite)`
5. **Custom domain** — Connect `pdfghar.in` in Domain Management. Amplify handles SSL automatically.

### Backend — AWS Lightsail (Docker)

1. **Create instance** — Ubuntu 24.04, minimum 2GB RAM.
2. **Open ports** — Networking → Firewall: TCP 80, TCP 443.
3. **Install Docker:**
  ```bash
   sudo apt update
   sudo apt install -y docker.io docker-compose-plugin
   sudo usermod -aG docker ubuntu
  ```
4. **Deploy API:**
  ```bash
   git clone <repo> ~/libreoffice-api
   cd ~/libreoffice-api
   # Create .env with API_KEY and ALLOWED_ORIGINS
   docker compose up -d
  ```
5. **SSL with Let's Encrypt:**
  ```bash
   sudo apt install -y certbot
   docker compose down
   sudo certbot certonly --standalone -d api.pdfghar.in
   # Update nginx.conf with SSL configuration
   docker compose up -d
  ```
6. **Auto-renewal** — Add cron job to renew certificate every 2 months.

### DNS — AWS Route 53


| Record           | Type      | Value                           |
| ---------------- | --------- | ------------------------------- |
| `pdfghar.in`     | A (Alias) | Amplify CloudFront distribution |
| `www.pdfghar.in` | CNAME     | Amplify CloudFront distribution |
| `api.pdfghar.in` | A         | Lightsail instance IP           |


---

## 13. API Reference

### Health Check

```
GET /health
```

No authentication required. Returns server status.

**Response:**

```json
{
  "status": "ok",
  "service": "libreoffice-api",
  "uptimeSeconds": 3600,
  "timestamp": "2026-04-14T05:27:52.040Z"
}
```

### Compress PDF

```
POST /compress-pdf
Headers: x-api-key: <API_KEY>
Body: multipart/form-data
  - file: PDF file (max 25MB)
  - level: "extreme" | "recommended" | "less"
```

**Response:** PDF file stream with headers:

- `X-Original-Name` — Original filename
- `X-Original-Size` — Original size in bytes
- `X-Compressed-Size` — Compressed size in bytes
- `X-Savings-Percent` — Compression percentage

### Split PDF

```
POST /split-pdf
Headers: x-api-key: <API_KEY>
Body: multipart/form-data
  - file: PDF file (max 25MB)
  - ranges: JSON string, e.g. [{"from":1,"to":3},{"from":5,"to":5}]
  - mergeRanges: "true" | "false"
```

**Response:**

- Single range: PDF file stream
- Multiple ranges with `mergeRanges=false`: ZIP file containing multiple PDFs

### Convert Document

```
POST /convert/:type
Headers: x-api-key: <API_KEY>
Body: multipart/form-data
  - file: Document file (max 25MB)
```

**Supported types:**


| Type          | Input | Output       |
| ------------- | ----- | ------------ |
| `docx-to-pdf` | .docx | .pdf         |
| `doc-to-pdf`  | .doc  | .pdf         |
| `xlsx-to-pdf` | .xlsx | .pdf         |
| `xls-to-pdf`  | .xls  | .pdf         |
| `pptx-to-pdf` | .pptx | .pdf         |
| `ppt-to-pdf`  | .ppt  | .pdf         |
| `html-to-pdf` | .html | .pdf         |
| `pdf-to-docx` | .pdf  | .docx        |
| `pdf-to-xlsx` | .pdf  | .xlsx        |
| `pdf-to-pptx` | .pdf  | .pptx        |
| `pdf-to-pdfa` | .pdf  | .pdf (PDF/A) |


**Response:** Converted file stream with `Content-Disposition` and `X-Original-Name` headers.

### Error Responses

All errors return JSON:

```json
{
  "error": "Description of what went wrong"
}
```


| Status | Meaning                    |
| ------ | -------------------------- |
| 401    | Missing or invalid API key |
| 413    | File exceeds 25MB limit    |
| 429    | Rate limit exceeded        |
| 500    | Internal server error      |


---

## 14. Security

### Data Privacy

- **Client-side tools** process files entirely in the browser. Files never leave the user's device.
- **Server-side tools** upload files to Supabase Storage temporarily. Files are auto-deleted after 1 minute.
- No user accounts or login required for tool usage.
- No analytics on file contents.

### API Security

- All API endpoints require `x-api-key` authentication.
- CORS restricts requests to allowed origins only.
- Rate limiting prevents abuse (500 req/15min global, 80 req/15min for heavy operations).
- File size limited to 25MB.
- HTTPS enforced on both frontend and API via Let's Encrypt.

### Infrastructure Security

- Supabase Row-Level Security (RLS) enabled on all tables.
- API keys are environment variables, never committed to git.
- Redis requires password authentication.
- Docker containers run as non-root users.
- Nginx handles SSL termination with automatic HTTP→HTTPS redirect.
- Security headers set via Amplify: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.

---

*Built with care by PDF Ghar team.*