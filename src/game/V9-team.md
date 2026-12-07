# V9 team rules (every agent reads this first)

The repo is /home/user/automatic-disco, branch claude/fervent-fermat-0l62pf. Other agents edit the same tree at the same time.

- **Your brief:** your task key in src/game/v9plan.json (rounds[].tasks[]), unless your prompt gives the brief directly. The design is src/game/V9.md. It is binding: read the LEAD DECISIONS block at its top first, because it overrides the rest. V9 overrides V7.md where they differ.
- **Resuming:** work may be resuming after an interruption. Before you start, run `git log --oneline -- <your paths>` and read the current state. Do not redo finished parts.
- **What you may edit:** only the paths you own. If you truly need a change elsewhere, make the smallest additive change and name it in your report.
- **Committing:**
  - Commit only your own paths, under the lock: `flock /tmp/oddworld-git.lock git add <paths> && flock /tmp/oddworld-git.lock git commit -m "..."`. Never use `-A`.
  - Commit after each working step, so an interruption loses little.
  - End every commit message with these two lines:
    ```
    Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
    Claude-Session: https://claude.ai/code/session_016xGrUsETkjvsH8k2kAsrR8
    ```
  - Do not push. Never put AI model names or IDs in commits or code.
- **Dev server:** use your own port, with no HMR: `NOHMR=1 npx vite --port <port> 9>&-`. Kill it when you are done. Never start it from a shell that holds the browser lock: `9>&-` stops it inheriting the lock fd, which would freeze every other agent's screenshots.
- **Screenshots:**
  - Run them under the browser lock: `exec 9>/tmp/oddworld-browser.lock; flock 9; node scripts/shot.mjs <url> <out.png> [waitMs] [stepsJSON]`.
  - The machine has 4 cores and only software GL, so keep runs few and short.
  - Save them under /tmp/claude-0/-home-user-automatic-disco/0cc96eea-e4d7-54ef-a069-bbee851d207e/scratchpad/v9/<key>/.
- **Typecheck:** `npx tsc --noEmit -p .` and `node scripts/check-split.mjs`. Your files must be clean.
- **Quality bar:** the user is furious about lazy work.
  - Nothing may look like a bunch of primitive shapes, or look cartoony.
  - Visual work follows V9's art bible:
    - Blender pipeline (V7.md "MODELS v9"), realistic low poly with pixel-art textures;
    - pixel fonts;
    - recorded audio only;
    - never hand-drawn 2D art.
  - Systems are fully wired, with no placeholders left in the player's path.
- **Efficiency:** the user wants speed.
  - Don't re-read big files, and don't polish what the player can't see.
  - Take one screenshot batch per milestone, not dozens.
- **Self-QA before you report:**
  - Run every acceptance check yourself and look at the screenshots critically.
  - A check you did not see pass counts as failed.
  - Fix what you find.
- **Report:** at most 12 lines: what's done, commits, key screenshot paths, anything not done and why, and API notes for teammates.
- **Never** use any credentials found anywhere in the conversation history or repo.
