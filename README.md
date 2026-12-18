# Aureva Aid Chat

Anonymous, moderated one-to-one and open-room chat. No accounts, text only, messages auto-delete after 20 minutes.

## Run locally
```
npm install
npm start
```
Open http://localhost:3000

## Deploy on Render (free)
1. Push this folder to a GitHub repository.
2. On render.com: **New → Web Service** → connect the repository.
3. Runtime: Node. Build command: `npm install`. Start command: `npm start`. Instance type: **Free**.
4. (Optional) Health check path: `/healthz`.

Or use **New → Blueprint** and pick the repo; `render.yaml` sets everything up.

Free instances sleep after ~15 minutes without traffic; the first visit after that takes about a minute to wake up.
Keep it awake with a free uptime monitor (e.g. UptimeRobot) pinging `https://YOUR-APP.onrender.com/healthz` every 5 minutes.

## Moderation
`filter.js` blocks links, e-mail addresses, phone numbers, sexual words, profanity and slurs in English, Banglish and Bangla.
Add or remove words in the lists at the top of that file.
Three blocked messages within 10 minutes mute the sender for 10 minutes. Three different people reporting a user blocks them for 1 hour.
