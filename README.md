# Labeld Stack game — starter project

## Included
- Responsive browser-based stack game (tap/click or Space)
- Local best score
- Supabase global score submission + top-10 leaderboard
- Embeddable game page, suitable for hosting on a subdomain or embedding by iframe

## Play locally
Open `index.html` in a browser. It runs locally without Supabase; local best is stored in the browser.

## Connect global scores
1. Create a Supabase project.
2. In Supabase SQL Editor, run the full `supabase.sql`.
3. In `game.js`, set `SUPABASE_URL` and `SUPABASE_ANON_KEY` using your project's URL and public anon key.
   Never use the service-role key in browser code.
4. Deploy the files to a static host (e.g. Vercel, Netlify, or another static web host).

## Embed on Labeld
Once deployed, test whether Labeld permits an iframe/embed HTML element. Example:

```html
<iframe src="https://play.yourdomain.com" title="Stack game" width="100%" height="760" style="border:0;border-radius:24px" allow="fullscreen"></iframe>
```

## Notes on security
The database function prevents direct table inserts and checks basic score bounds, but a client-submitted score can still be manipulated. For a public competitive leaderboard, add server-side game verification/rate limits (e.g. Edge Function, signed game sessions, replay/score validation) before treating rankings as authoritative.
