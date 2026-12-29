# circuit-build-manual

An [Agent Skill](https://agentskills.io) that makes interactive 3D, step-by-step soldering manuals for perfboard circuits, in the style of a brick-set instruction booklet. It can also model an existing hand-soldered board from photos.

The agent writes a small data file describing the board, parts, wiring and steps. The bundled three.js engine turns that into one self-contained HTML page: jump to any step, rotate / zoom / pan, tap a part for its value and holes, flip the board to see the solder side.

## What it can do

- **Design and build:** from a parts list or idea to a verified hole-by-hole layout and a numbered manual
- **As-built from photos:** rebuild a real board in 3D from top and underside photos, with honest notes on what is inferred
- **Improve:** update a manual from a screenshot, a photo of the real part, or feedback
- **Check before you solder:** a script finds shorts, open nets, holes used twice, crossing wires and colliding parts

## Install

Copy this folder, or download it as a zip from `/connect/skill/` on the EngineersPrototype site. No account is needed.

| Tool | How |
|---|---|
| Claude Code | Copy this folder to `~/.claude/skills/circuit-build-manual/` (or `.claude/skills/` in a repo) |
| Claude (web / desktop) | Upload the zip where you manage skills. It must contain `circuit-build-manual/SKILL.md` |
| Codex | Copy this folder to `~/.agents/skills/circuit-build-manual/` (or `.agents/skills/` in a repo) |
| Other Agent Skills tools | Put the folder wherever that tool reads skills from |

Requirements on the machine where the agent runs: Node.js 16+. Optional: Playwright with Chrome for rendering checks, Python 3 with Pillow for the photo tool.

## Try it without an agent

For a data-only project, run these commands in the skill directory. See [Project JSON v1](references/project-json.md) for the schema and validation API. The [starter library](references/library.md) explains part selection, draft status, patterns and reference builds.

```bash
npm ci
node scripts/library.js rebuild B01@3 --drafts
node scripts/verify.js examples/555-blinker/revision-3.json --json
node scripts/build.js examples/555-blinker/revision-3.json --inline-three --out dist
```

Trusted local JavaScript projects still work without installing packages.

```bash
node scripts/verify.js examples/ic-tester-5x7/project.js --map
node scripts/build.js  examples/ic-tester-5x7/project.js --out /tmp/demo
open /tmp/demo/index.html          # or double-click it
```

## Layout

```
SKILL.md          entry point: the workflow
references/       the method in depth (research, layout, project format, step writing, UI, photos, improving)
assets/           helpers.js, engine.js, shell.html, vendored three.js r128
scripts/          verify.js, build.js, screenshot.js, zoom_photo.py
examples/         a designed build, an as-built model, and one of every part
evals/            test prompts for checking the skill with a fresh agent
```

## Testing changes

Rebuild and look at all three examples after touching `assets/`:

```bash
for p in ic-tester-5x7 as-built-7x9 part-zoo; do
  node scripts/verify.js examples/$p/project.js && node scripts/build.js examples/$p/project.js --out /tmp/cbm/$p \
    && node scripts/screenshot.js /tmp/cbm/$p/preview.html --steps all --stage --sheet --smoke --out /tmp/cbm/$p/shots
done
```

`evals/` holds test cases in the layout `claude plugin eval` reads; they also work as plain prompts to hand to any agent that has the skill.

## Limits

- Perfboard with one pad per hole. Stripboard is not supported by the checker.
- Low-voltage hobby circuits. Not a basis for mains wiring.
- Part models are simplified and sized from standard dimensions; compare them with your real parts before soldering.

## License

Apache License 2.0. See `LICENSE`. Copyright 2026 Real-Engineers.

The skill is free and open source. EngineersPrototype, the hosted catalogue and MCP server built on it, is a separate service with free and paid plans.

## Third-party

`assets/vendor/` contains three.js r128 and its OrbitControls, MIT licensed (see `assets/vendor/THREE-LICENSE.txt`).
