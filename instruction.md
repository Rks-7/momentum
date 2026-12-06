Step 0: Push Your Updated Code to GitHub

Make sure the deployment configs we added (render.yaml, frontend/vercel.json, backend/internal/mailer/mailer.go, etc.) are pushed to your GitHub repo (Rks-7/momentum) first:

bash
git add .
git commit -m "Add free-tier deployment config and Brevo/Resend email support"
git push origin main

(Double-check that backend/.env and frontend/.env.local are not staged — .gitignore excludes them.)

Step 1: Set Up the Free Database (Neon)
Go to neon.tech and sign up (no credit card required).
Click Create a project:
Name: momentum
Postgres version: 16 (or 15)
Region: pick the one closest to your Render region (e.g., US East (Ohio/N. Virginia) or Singapore).
On the project Dashboard, click Connect → copy the Connection string (choose Pooled or Direct, e.g.):
text
postgresql://neondb_owner:PASSWORD@ep-xxxx-xxxx.us-east-2.aws.neon.tech/neondb?sslmode=require
Save this as your DATABASE_URL.
You do not need to run SQL migrations manually — the Go backend runs all embedded migrations automatically on startup.

(If using Supabase instead: go to Project Settings → Database → Connection string → URI, select Session pooler on port 5432, and use that URI as DATABASE_URL.)

Step 2: Set Up the Free Email / OTP Service (Brevo)

Brevo gives you 300 emails/day free over HTTPS (port 443), so it never gets blocked by Render's free tier, and you do not need to buy a custom domain.

Go to brevo.com and create a free account.
Verify your sender email (required so Brevo can send from your Gmail):
In Brevo, click your profile/name (top right) → Senders, Domains & Dedicated IPs → Senders → Add a sender.
From Name: Momentum
From Email: your Gmail address (e.g., yourname@gmail.com)
Open your Gmail inbox and click the verification link Brevo sends you.
Create an API key:
Click your profile/name (top right) → SMTP & API → API Keys tab → Generate a new API key.
Name it momentum-prod, copy the key (starts with xkeysib-...), and save it.
You will use these two env vars on the backend:
BREVO_API_KEY = xkeysib-...
EMAIL_FROM = Momentum <yourname@gmail.com> (must match the verified sender email)
Step 3: Deploy the Free Backend (Render)

Go to render.com and sign in with GitHub.

Option A (Fastest — using render.yaml Blueprint):

Click New + → Blueprint.
Select your GitHub repository (Rks-7/momentum).
Render detects render.yaml automatically.
Fill in the prompted secret environment variables:
DATABASE_URL: your Neon URI from Step 1
FRONTEND_URL: put http://localhost:5173 for now (we will update this right after Vercel gives us your live URL in Step 4)
EMAIL_FROM: Momentum <yourname@gmail.com>
BREVO_API_KEY: your xkeysib-... key from Step 2
(Leave RESEND_API_KEY blank)
Click Apply.

Option B (Manual Web Service setup):

Click New + → Web Service → connect Rks-7/momentum.
Root Directory: backend
Runtime: Go
Build Command: go build -o main ./cmd/server
Start Command: ./main
Instance Type: Free
Health Check Path: /healthz
Add the environment variables:
PORT = 8080
DATABASE_URL = (Neon URI from Step 1)
JWT_SECRET = (generate a 32+ char random string, e.g. openssl rand -hex 32)
FRONTEND_URL = http://localhost:5173 (updated in Step 5)
EMAIL_FROM = Momentum <yourname@gmail.com>
BREVO_API_KEY = xkeysib-...

Wait for the deploy to finish, then copy your backend URL from Render (e.g., https://momentum-backend-xxxx.onrender.com).

Verify it in your browser or terminal:

text
https://momentum-backend-xxxx.onrender.com/healthz

It should return {"status":"ok"}.

Step 4: Deploy the Free Frontend (Vercel)
Go to vercel.com and sign in with GitHub.
Click Add New... → Project → import Rks-7/momentum.
Configure the project:
Root Directory: click Edit and select frontend.
Framework Preset: Vite (auto-detected).
Build Command: npm run build
Output Directory: dist
Expand Environment Variables and add:
Name: VITE_API_URL
Value: https://momentum-backend-xxxx.onrender.com (your Render URL from Step 3 — no trailing slash)
Click Deploy.
Once deployed, copy your Vercel URL (e.g., https://momentum-xxxx.vercel.app). (SPA refreshes on /login, /register, etc. are handled automatically by vercel.json.)
Step 5: Connect CORS Between Frontend & Backend
Go back to Render → your momentum-backend service → Environment.
Update FRONTEND_URL to your live Vercel URL (you can comma-separate multiple origins if you also want local dev to hit it):
text
https://momentum-xxxx.vercel.app
(or https://momentum-xxxx.vercel.app,http://localhost:5173)
Click Save Changes (Render will automatically restart/redeploy the backend).
Step 6: End-to-End Smoke Test
Open https://momentum-xxxx.vercel.app/register.
Enter your email and submit:
Note: On Render's Free Tier, the first request after 15 minutes of inactivity takes ~30–50 seconds while the container wakes up.
Check your email inbox for the 6-digit OTP from Momentum (sent via Brevo).
Enter the OTP on /verify-otp → set your password on /set-password → complete onboarding.