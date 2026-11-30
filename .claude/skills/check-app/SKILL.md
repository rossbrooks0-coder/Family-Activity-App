---
name: check-app
description: Open Little Explorers in a test browser at phone size and run through the main journeys (setup, Explore, activity bar, filters, sort, map docking and dragging, saving, place pages), reporting any failures or page errors with screenshots. Use before shipping a change, or when the owner reports something broken.
---

# Check the app

Runs a saved smoke test with Playwright (pre-installed in cloud sessions) against the files on disk - no server needed.

```bash
node .claude/skills/check-app/check-app.js "$PWD" /tmp/check-app-shots
```

- Each line prints `ok` or `FAIL` with what was checked. The script exits non-zero if anything failed or the page threw an error.
- Screenshots of the key screens are saved to the folder given (second argument). Look at them to spot visual problems, then show the owner the relevant ones.
- Map pictures (OpenStreetMap tiles) usually can't load in the sandbox, so the map background is grey; pins, cards and docking still work.
- When you add a feature, add a check for it to `check-app.js` so it keeps working.
