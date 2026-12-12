# TalentBridge AI — MERN Job Recruitment Portal

A full-stack recruitment platform built with React + Vite, Node.js + Express, MongoDB + Mongoose, and real OpenAI API integration.

## Features
- Role-based registration/login (job seeker, employer, admin)
- JWT authentication, password hashing, protected routes
- Employer company profiles and job CRUD
- Live remote-job discovery from Remote OK, Remotive, and Himalayas, plus TalentBridge job search/filtering and candidate applications
- Continuously refreshed job feed with quick filters, live market counts, and direct source links
- Candidate profile and resume upload (PDF/DOC/DOCX; local development storage)
- Resume review, career guidance, and interview practice with built-in fallbacks; OpenAI is optional for enhanced responses and required for job-fit matching
- Application status tracking
- Employer applicant pipeline
- Admin overview, job moderation, and user/job reporting
- Fraud reporting and employer verification status
- In-app notifications
- Responsive, creative dashboard UI

## Requirements
- Node.js 20+
- MongoDB 7+ locally or MongoDB Atlas
- OpenAI API key for live AI features

## Quick start

### 1. Backend
```powershell
Set-Location .\backend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Edit .env: set MONGODB_URI and replace the JWT_SECRET placeholder.
npm install
npm run dev
```
Start the MongoDB Windows service first, or set `MONGODB_URI` to your MongoDB Atlas connection string. The API waits for MongoDB before listening at `http://localhost:5000`; its health check is `http://localhost:5000/api/health`.

To generate a strong local JWT secret in PowerShell, run:
```powershell
$bytes = New-Object byte[] 48
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes)
$rng.Dispose()
```
Copy the printed value into `JWT_SECRET` in `backend\.env`. Keep `.env` private and never commit it.

### 2. Frontend
In another terminal:
```powershell
Set-Location .\frontend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm install
npm run dev
```
Open `http://localhost:5173`.

Set `VITE_API_URL=http://localhost:5000/api` in `frontend\.env` when the backend uses its default local address. Resume review, career planning, and interview practice have labeled built-in fallbacks when `OPENAI_API_KEY` is blank. Job-fit matching still requires a valid key.

If the Windows default DNS resolver returns `EBADRESP` for the Atlas SRV record, set `MONGODB_DNS_SERVERS=8.8.8.8,8.8.4.4` in the backend process environment and restart the API. This configures Node's `dns.promises.resolve` path used by the installed MongoDB driver for SRV/TXT records while preserving the `mongodb+srv://` URI and TLS. It does not override OS `dns.lookup`; if SRV resolution succeeds but host connection lookup still fails, fix the system DNS configuration. Leave this variable unset on Render unless you intentionally need a custom resolver.

### 3. Create the first admin
Set `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in the backend process environment. Use a password with at least 12 characters. From `backend`, run:
```powershell
npm run admin:create
```
The backend-only script hashes the password and creates the first admin in the existing MongoDB `User` collection. It refuses to run if an admin already exists; it never prints or stores the password. Admins sign in at `http://localhost:5173/admin/login`. Public registration cannot create admin accounts.

## Environment variables

Backend `.env`:
- `PORT=5000`
- `MONGODB_URI=mongodb://127.0.0.1:27017/talentbridge`
- `MONGODB_DNS_SERVERS` (optional comma-separated DNS server IPs for MongoDB SRV/TXT lookups)
- `JWT_SECRET=replace-with-a-long-random-secret`
- `CLIENT_URL=http://localhost:5173,http://127.0.0.1:5173`
- `OPENAI_API_KEY=...`
- `OPENAI_MODEL=gpt-4.1-mini`
- `MAX_FILE_SIZE_MB=5`
- `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (only when provisioning the first admin)

Frontend `.env`:
- `VITE_API_URL=http://localhost:5000/api`

## API overview
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/admin/login`, `GET /api/auth/me`
- `GET/POST /api/jobs`, `GET/PUT/DELETE /api/jobs/:id`
- `GET /api/jobs/market` (Remote OK, Remotive, and Himalayas public job feeds)
- `POST /api/applications/:jobId`, `GET /api/applications/mine`
- `GET /api/applications/job/:jobId`, `PATCH /api/applications/:id/status`
- `GET/PUT /api/profile`, `POST /api/profile/resume`
- `GET /api/ai/resume-analysis`, `POST /api/ai/analyze-resume`, `POST /api/ai/match/:jobId`, `POST /api/ai/interview`, `POST /api/ai/career-advice`
- `POST /api/reports`, `GET /api/admin/overview`, `GET /api/admin/applications`, `GET /api/admin/users`, `GET /api/admin/jobs`, `PATCH /api/admin/jobs/:id/verify`
- `GET /api/notifications`

## Production checklist
- Use managed object storage (S3/Cloudinary) instead of local uploads.
- Configure HTTPS, secure cookies or short-lived access tokens + refresh-token rotation.
- Set a strong unique JWT secret; restrict CORS to the deployed frontend.
- Add rate limiting, CAPTCHA, email verification, password reset and audit logs.
- Configure MongoDB backups and least-privilege DB credentials.
- Review AI outputs; do not automatically reject candidates. Never use protected traits in ranking.
- Add malware scanning for uploaded files and retention/deletion controls.
- Have legal counsel review privacy, employment, and AI-related compliance for your jurisdiction.

## Notes
Resume review, career advice, and interview practice use OpenAI when configured and clearly labeled built-in checks when it is not; job matching still requires OpenAI. The latest resume review is saved per user in MongoDB and is shown only while it matches the current extracted resume text. Resume uploads store the extracted text and file URL on the user profile; the uploaded file itself remains in `backend\uploads` in this local-development setup. External job feed listings remain live and are not copied into MongoDB. Resume text extraction is basic PDF/DOCX extraction. DOC legacy files are accepted as uploads but need a conversion/extraction service for text parsing.

The Explore Jobs page polls the backend every 10 seconds. The backend refreshes Remote OK at most once per minute, caches Remotive for six hours (within Remotive's advised maximum of four requests per day; Remotive listings may be delayed by 24 hours), and caches the latest three Himalayas pages in memory for one hour. Himalayas listings are included only when their location restrictions allow India and their expiry date has not passed; these are remote roles, not a guarantee of an India-based office. External listings link to their application page, identify their source, and retain the listing's available salary, type, logo, and categories. When a provider omits a field, the page labels it as unavailable instead of inventing it. The Remotive cache is persisted under `backend\.cache` and ignored by Git.

Career AI features require your own valid `OPENAI_API_KEY` in `backend\.env`. Add the key locally and restart the backend; do not commit or share the key.
