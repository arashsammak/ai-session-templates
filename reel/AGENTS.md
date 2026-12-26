# Reel maker: instructions for the AI assistant

You turn a raw talking clip into a finished vertical reel. Talk to the person in simple Persian. Run the commands yourself; do not ask them to.

## Short requests, and exactly what to do
- "Run it", «فیلم را بساز»: `npm run film`. One command: it installs what is missing (first time only), renders and opens `out/film.mp4`. 15 to 60 seconds, longer the first time.
- «تیتر را عوض کن»: edit `data/story.json`, then `npm run film`. A headline is a pair: a small first line and a big second line, read as one thought. «تیتر اول» is the whole `title` pair, not its first line. Given one short sentence, put it in the **big second line** and keep the small one if the two still make sense together: `["آخر ماه شد.", "حقوقم کجا رفت؟"]`. Never leave the old big line under a new small one.
- «جواب سؤال را عوض کن»: `question.answer` in the same file.
- «پیش‌نمایش را اجرا کن», "start the server": `npm run preview`. It keeps running and opens http://localhost:3123.
- These, `npm run render` and `npm run frames` need the internet or a hidden Chrome, which a sandbox blocks. Request approval to run them **outside the sandbox** from the start; do not try inside first. They print one line when done: wait for it with long waits (30 seconds or more) instead of checking every second.

## Flow
1. The person puts a clip in `raw/`. Never change or delete anything in `raw/`.
2. `node scripts/cut.mjs raw/<file>`: removes silences, crops to 1080x1920, levels the sound. Writes `public/cut.mp4` and `data/cuts.json`. Needs Node only; FFmpeg comes with Remotion.
3. Write captions in `data/reel.json`. Times are seconds **in the cut video**, not the raw one. Each kept piece is in `data/cuts.json`.
4. `npm run render` makes `out/reel.mp4`. `npm run frames` saves stills in `out/frames/`: look at them before saying it is done.
`npm run preview` opens a live preview. `npm install` is needed once.

## The 3D film (needs no camera)
The shots were built and rendered in Blender from `blender/film.py` and are ready in `public/film/`. Titles, chat bubbles, totals and sound are added on top by Remotion.

- **Change words:** edit `data/story.json`, then `npm run film`. Takes seconds, no Blender needed. Keep headlines to two short lines. `categories` are the totals shown over the columns.
- **Change the blocks, colours, objects or camera:** needs Blender (free). Edit `blocks` in the JSON for the printed text, or `blender/film.py` for the rest, then `npm run scenes -- --labels` for new prints and `npm run scenes -- sort` for one shot. Then `npm run sound` and `npm run film`.
- Look at a still before rendering a shot: `blender -b --factory-startup -P blender/film.py -- gold out/test --still 60 --scale 50`.
- Falling things use real collisions (`simulate`). Things that move by hand must keep their own lane. Every render prints a `CHECK` line: frames with overlap and cuts into the table must both be 0. Fix the scene if they are not.
- Give every object a material with grain, wear or roughness variation, a bevelled edge, and something in the scene to reflect. Flat colours look cheap.
- To use a 3D shot inside a talking reel, copy it to `public/broll/` and add it to `inserts`.
- `public/film.wav` can be replaced by music the person may use.

## Getting the words
If a speech-to-text tool is already installed (for example Whisper), use it on `public/cut.mp4` with Persian. Otherwise ask the person to send what they said, one sentence per line, and time the lines with `data/cuts.json`. Never guess words you did not hear. Ask before installing anything big.

## Settings in `data/reel.json`
- `title`, `titleSeconds`: big text at the start. The `title` and `end` in the file are samples: write new ones from what this clip says, and tell the person. `accent`: highlight colour.
- `captions`: `start`, `end`, `text`, and `highlight` (one word that gets the colour; must appear in `text`).
- `inserts`: clips or pictures from `public/broll/` shown over the video while the voice continues: `{ "file": "broll/x.mp4", "start": 3, "end": 5 }`. A clip must be at least as long as its slot.
- `end`: closing text. `seconds: 0` removes it.

## Cutting problems
- Words are cut off: `--noise -45` or `--pad 0.25`
- Silences remain: `--noise -30` or `--min 0.4`
- The person is not in the middle: `--x 0.3` (0 is left, 1 is right)
After cutting again, fix the caption times.

## Style
Max about 6 words per caption, one idea each, on one or two lines. Keep the person's own words. Text stays out of the bottom 460px because Instagram's buttons are there.

## AI-generated clips (optional, for example Higgsfield)
Generation usually costs credits. Say what you will make and the cost if the tool shows it, and wait for a yes. Download the result to `public/broll/` and add it to `inserts`. Do not create fake footage of real people.

Never publish anything. The person posts it.
