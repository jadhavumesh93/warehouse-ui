# Warehouse Management System - UI

This is the React + TypeScript frontend for the Warehouse Management System. 
The backend (API) repository is available here: [https://github.com/jadhavumesh93/warehouse-api](https://github.com/jadhavumesh93/warehouse-api).

## Hosted Services
- **Hosted UI:** [https://warehouse-ui-zeta.vercel.app/](https://warehouse-ui-zeta.vercel.app/)
- **Hosted API:** [https://warehouse-api-z190.onrender.com/health](https://warehouse-api-z190.onrender.com/health)
- **Browser Login URL:** [https://warehouse-ui-zeta.vercel.app/](https://warehouse-ui-zeta.vercel.app/)

## Supported Runtime
- **Node.js:** v18+ (Tested on v20)
- **Package Manager:** npm

## Local Setup

1. **Install dependencies:**
   ```
   npm install
   ```

2. **Environment Variables:**
   
   Copy .env.example to .env and set the API URL:
   
   The frontend supports `VITE_API_BASE_URL`, `REACT_APP_API_BASE_URL`, and `API_BASE_URL`. For local development, set:

   ```
   VITE_API_BASE_URL=http://127.0.0.1:8000
   ```
   
   (Note: In the hosted Vercel environment, `API_BASE_URL` is used to bypass Vercel's sensitive prefix restrictions, which is handled by the custom envPrefix in vite.config.ts).

3. **Start the Development Server:**
   ```
   npm start
   ```
   The UI will be available at http://127.0.0.1:3000 (or the port specified by PORT).

## Testing (Playwright):
   The project includes end-to-end tests using Playwright. Ensure the API and UI servers are running locally before executing tests.
   1. Install Chromium for Playwright:
   ```
   npx playwright install chromium
   ```

   2. Set Environment Variables:
   ```
   set EVAL_ADMIN_USERNAME=demo_admin
   set EVAL_ADMIN_PASSWORD=your_password
   # ... (set the other 4 EVAL_* variables)
   ```

   3. Run Tests:
   ```
   npm test
   ```

   Recorded Results: 3 tests passing (covering map rendering, load/unload workflow, and auditor role restrictions).

## Documentation:
- [DESIGN.md](https://github.com/jadhavumesh93/warehouse-ui/blob/main/DESIGN.md) - Architecture, assumptions, trade-offs, and requirement traceability.
- [AI_USAGE.md](https://github.com/jadhavumesh93/warehouse-ui/blob/main/AI_USAGE.md) - Notes on AI tools used and verification steps.

## Demo Accounts (Hosted):
The hosted database is seeded with the following accounts (passwords are supplied in the submission form):
- Admin : `demo_admin`
- Auditor : `demo_auditor`
- Technician : `demo_technician`

## Known Limitations:
- **Cold Starts**: The API is hosted on Render and the database on Neon (both free tiers). They will sleep after 15 minutes of inactivity, causing a 30-50 second delay on the first request. Once active, the 3-second polling meets the 5-second freshness requirement.

- **Token Revocation**: JWT access tokens are not blacklisted on logout. Deactivating a user prevents future token refreshes, but an existing access token remains valid until it expires (30 minutes).

- **Hard Deletes**: Unloading a pallet is a hard delete (removes the DB row). There is no historical audit log of unloaded pallets.

- **Historical Chart**: Seed data provides 6 days of history; the 7th day is computed live.