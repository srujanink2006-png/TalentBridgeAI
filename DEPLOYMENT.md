# Deploying TalentBridge AI

## 1. Run locally

### Requirements
- Node.js 20 or newer
- MongoDB running locally or a MongoDB Atlas connection

### Backend
```powershell
cd backend
Copy-Item .env.example .env
npm install
npm start
```

Set `MONGODB_URI` and `JWT_SECRET` in `backend/.env`. The API starts at `http://localhost:5000`; verify `http://localhost:5000/api/health`.

### Frontend
```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`. `frontend/.env` can use `VITE_API_URL=http://localhost:5000/api`.

## 2. Create MongoDB Atlas

1. Create a free Atlas cluster.
2. Add a database user with read/write access.
3. Allow network access for `0.0.0.0/0` only during initial setup, or add Render's outbound IP policy if your Atlas plan supports fixed IP allowlisting.
4. Use **Database > Connect > Drivers** and copy the connection string.
5. Replace `<username>`, `<password>`, and database name:
   `mongodb+srv://<username>:<password>@<cluster>/talentbridge_ai?retryWrites=true&w=majority`
6. URL-encode special characters in the username or password.

## 3. Deploy the backend on Render

1. Push the project to GitHub.
2. In Render, create a **Web Service** from the repository.
3. Use:
   - Root directory: `backend`
   - Build command: `npm install`
   - Start command: `npm start`
   - Health check path: `/api/health`
4. Add these environment variables:
   - `NODE_ENV=production`
   - `MONGODB_URI=<your Atlas connection string>`
   - `MONGODB_DNS_SERVERS` (optional; leave unset to use Render's DNS, or configure comma-separated resolver IPs if needed)
   - `JWT_SECRET=<a long random secret>`
   - `CLIENT_URL=https://<your-vercel-domain>.vercel.app`
   - `OPENAI_API_KEY=<optional>`
   - `OPENAI_MODEL=gpt-4.1-mini`
   - `MAX_FILE_SIZE_MB=5`
   - `RESUME_STORAGE_DIR=/var/data/talentbridge-resumes`
5. Deploy and test `https://<render-service>.onrender.com/api/health`.

Generate `JWT_SECRET` with:
```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
```

### Persistent resume storage on Render

Resume files are stored outside the database. Configure a Render Persistent Disk so files survive service restarts and redeployments:

1. In the Render web service, add a Persistent Disk and set its mount path to `/var/data`.
2. Set `RESUME_STORAGE_DIR=/var/data/talentbridge-resumes` in the service environment.
3. Keep the disk attached to the same service; do not change its mount path without moving the files.
4. Deploy and verify an authenticated resume upload and download.

The backend fails to start in production if `RESUME_STORAGE_DIR` is missing or not an absolute path, rather than silently saving files to ephemeral storage. Local development uses `backend/uploads` by default; `RESUME_STORAGE_DIR=./uploads` in `.env` is optional.

Existing resume files on an earlier ephemeral Render filesystem will not be available after that instance is replaced. Candidates whose files are missing must upload them again. If the old instance is still running and its files need to be retained, copy them to the persistent disk before replacing that instance.

## 4. Deploy the frontend on Vercel

1. Import the same GitHub repository in Vercel.
2. Set Root Directory to `frontend`.
3. Vercel should detect Vite. Use:
   - Build command: `npm run build`
   - Output directory: `dist`
4. Add:
   - `VITE_API_URL=https://<render-service>.onrender.com/api`
5. Deploy.
6. Add the resulting Vercel URL to Render's `CLIENT_URL`.

`frontend/vercel.json` rewrites React Router paths to `index.html`.

## 5. Connect and test

1. Redeploy the backend after changing `CLIENT_URL`.
2. Redeploy the frontend after changing `VITE_API_URL`.
3. Open the Vercel site.
4. Register a seeker account and an employer account.
5. Confirm login, profile update, resume upload, job posting, application submission, notifications, and AI fallback features.
6. Provision the first administrator from a trusted backend environment by setting `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`, then running `npm run admin:create` from the backend directory. The script refuses to create another admin and stores only a bcrypt hash. Never create admin accounts through public registration or place admin credentials in frontend environment variables.

## 6. Common deployment errors

### Backend exits immediately
Check `MONGODB_URI`, database credentials, Atlas network access, and `JWT_SECRET`.

### CORS error
Set `CLIENT_URL` to the exact Vercel origin without a trailing slash. Multiple origins may be comma-separated.

### Frontend calls localhost
Set `VITE_API_URL` in Vercel, then redeploy. A normal Vite build does not read local `.env` values from an existing deployment.

### Resume upload works but text is empty
PDF and DOCX text extraction requires a readable, text-based resume. Scanned PDFs without selectable text and legacy `.doc` files are not supported; convert them to PDF or DOCX before uploading.

### 401 after deployment
Ensure the same `JWT_SECRET` remains configured and redeploying did not change it. Existing tokens become invalid when `JWT_SECRET` changes.

### MongoDB timeout
Verify Atlas network access, connection-string password escaping, cluster status, and the database username.
