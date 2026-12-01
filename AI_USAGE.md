# AI Usage

## Tools Used
- **DeepSeek**: Used as a pair-programming assistant for generating code (Django setup, React components), and debugging runtime errors (specifically Playwright test strictness, trailing slashes, and React state warnings).

## Verification & Corrections
- **Backend**: The AI initially suggested using a `ForeignKey` for the `Pallet.location` relationship. I corrected this to a `OneToOneField` to enforce the "one pallet per cell" constraint at the database level, which I verified using Django shell tests.
- **Authentication**: The AI's initial refresh-token implementation allowed deactivated users to mint new tokens. I corrected this by adding an `is_active` check inside the refresh view to ensure the backend remains the source of truth for permissions.
- **Testing**: The AI's Playwright script failed initially due to strict-mode violations (toast text matching cell text) and an overlapping modal backdrop. I fixed this by utilizing `{ exact: true }` selectors and adding explicit waits for the modal to detach from the DOM before clicking the map cells.
- **Frontend Build**: Caught a TypeScript mismatch in `ApiResult` that Vite ignored locally but blocked the Vercel production build. Fixed by updating the intersection type.

## Remaining Uncertainty
- The historical chart uses a combination of seeded database snapshots and a live "today" calculation. While functional, a production system would require a scheduled cron job (e.g., Celery) to generate these snapshots daily.
- Hosted free tiers (Render/Neon) enforce cold-starts which delay the initial page load, though the 5-second polling requirement is met once the app is active.