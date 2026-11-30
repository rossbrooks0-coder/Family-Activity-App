---
name: ship
description: Ship a finished change to Little Explorers so the owner can see it on their phone - checks the code, makes sure the offline copy version is bumped, commits, and pushes to the session branch and the GitHub Pages branch. Use at the end of every change the owner asked for.
---

# Ship a change

Run these steps in order from the project root. Stop and tell the owner if any step fails.

1. **Check the code parses**
   ```bash
   for f in *.js screens/*.js; do node --check "$f" || echo "SYNTAX ERROR in $f"; done
   ```

2. **Make sure the offline copy is bumped** (the hook normally already did this; running it again is safe)
   ```bash
   .claude/hooks/bump-sw-cache.sh; grep -o 'little-explorers-v[0-9]*' sw.js
   ```
   If app files changed but the number in `sw.js` matches the last commit, phones won't update - fix it before going on.

3. **Run the app check** if the change touched what the app does or looks like: use `/check-app`. Don't ship with page errors.

4. **Commit** everything with a short message saying what changed for the user, ending with the attribution lines the session asks for.
   ```bash
   git add -A && git commit -m "<what changed>"
   ```

5. **Push to both branches** - the session's own branch, and `claude/amazing-noether-y4sz6f`, which GitHub Pages serves to the owner's phone (the owner has approved this):
   ```bash
   B=$(git branch --show-current)
   git push -u origin "$B"
   git push origin "$B":claude/amazing-noether-y4sz6f
   ```
   If the Pages branch push is rejected because it has commits this branch lacks, don't force it: fetch it, merge, push again, and tell the owner.

6. **Tell the owner** in plain language what changed, and that it'll reach their phone in a minute or two (close and reopen the app to pick it up).
