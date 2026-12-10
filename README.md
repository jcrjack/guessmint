# Guessmint

Public frontend for the live Guessmint trivia game. Netlify publishes the `public/` directory without a build command. The application calls `/api/`, which Netlify forwards to the existing Guessmint game server. The competitive question bank and server source are maintained separately.

### Cloudflare chart games

Currency Graph fetches one rolling year of ECB observations. Stock Graph selects three of four launch companies (AAPL, MSFT, GOOGL and NVDA) and requests split-adjusted daily closes. Set the Worker secret `TWELVE_DATA_API_KEY` only after confirming rights for public game display. Until configured, the stock screen reports the missing feed. Company clues and annual figures are dated editorial snapshots with issuer and SEC sources.

The SQLite Durable Object stores one daily chart per symbol and the first guess per browser token. Crowd lines are anonymous and become available after submitting. Switching Currency Graph from Netlify starts a new score store. The separate online quiz service still handles competitive results, rooms, checkout and recovery. Daily Mix saves progress on the current browser, with repeat mixes on the Unlimited screen for active members.
