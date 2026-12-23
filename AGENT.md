# Agent Notes

- Bot state file lives outside the repo (`../../bot-state.json` relative to `node/bot.mjs`).
- Secrets never enter the repo.
- NYSE session dates for this week: Dec 23, 24 (early close), 28, 29, 30 2026.
- The repo must stay frozen after submission so the `commit8` used in `mf1` order tags keeps matching the submitted commit.
