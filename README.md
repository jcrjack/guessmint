# Guessmint

Public frontend for the live Guessmint trivia game. Netlify publishes the `public/` directory without a build command. The application calls `/api/`, which Netlify forwards to the existing Guessmint game server. The competitive question bank and server source are maintained separately.

### Cloudflare chart games

Currency Graph fetches one rolling year of ECB observations. Stock Graph selects three of four launch companies (AAPL, MSFT, GOOGL and NVDA) and requests split-adjusted daily closes. Set the Worker secret `TWELVE_DATA_API_KEY` only after confirming rights for public game display. Until configured, the stock screen reports the missing feed. Company clues and annual figures are dated editorial snapshots with issuer and SEC sources.

The SQLite Durable Object stores one daily chart per symbol and the first guess per browser token. Crowd lines are anonymous and become available after submitting. Switching Currency Graph from Netlify starts a new score store. The separate online quiz service still handles competitive results, rooms, checkout and recovery. Daily Mix saves progress on the current browser, with repeat mixes on the Unlimited screen for active members.

### Daily question calendar

Daily Mix and local Daily use a shared UK-date edition. Five fixed rotations each supply one question. The shortest rotation exceeds 31 days. Unlimited practice draws independently. The hosted competitive API maintains its own calendar. Run `node --test tests/daily-calendar.test.js` before changing a rotation. Introduce future calendars at an explicit date and check the preceding 31 editions across the change.

Geography facts are derived in part from [Countries (ODbL)](https://github.com/mledoze/countries), element facts from [Periodic Table JSON](https://github.com/Bowserinator/Periodic-Table-JSON), and historical team participation from [The Fjelstul World Cup Database](https://github.com/jfjelstul/worldcup).
