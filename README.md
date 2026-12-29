# EngineersPrototype plugin

Plan and build small electronics projects with your AI assistant. The plugin adds two things:

- **The EngineersPrototype MCP server.** Look up parts with documented dimensions and pinouts, read circuits and labs, check layouts, and save perfboard or breadboard projects to your account.
- **The `circuit-build-manual` skill.** Design a perfboard circuit, check it for shorts and open connections, and make a step-by-step 3D build guide. It can also model a finished board from photos.

## Install

### Claude Code

```sh
claude plugin marketplace add Real-Engineers/engineersprototype-plugin
claude plugin install engineersprototype@engineersprototype
```

Then run `/mcp` in Claude Code and sign in to `engineersprototype`.

### Codex

```sh
codex plugin marketplace add Real-Engineers/engineersprototype-plugin
codex plugin add engineersprototype@engineersprototype
codex mcp login engineersprototype
```

### Gemini CLI

```sh
gemini extensions install https://github.com/Real-Engineers/engineersprototype-plugin
```

### Skill only

```sh
npx skills add Real-Engineers/engineersprototype-plugin
```

## What you need

- A free [EngineersPrototype account](https://engineersprototype.com/sign-in) for the MCP server. The skill works without one.
- Node.js 16 or later for the skill. Screenshots also need Playwright with Chrome, and the photo tool needs Python 3 with Pillow.

## Try it

- Find a 5 mm red LED. Show its dimensions and pinout.
- Copy the 555 LED blinker into my projects on a breadboard, then show me the checks.
- Design a 555 LED blinker on a 5 × 7 cm perfboard and make the 3D guide.

## Safety

Designs are drafts. A layout check does not prove that a circuit works. Use them for low-voltage hobby projects only, never mains wiring, and compare every part with its datasheet before you solder.

## Data and privacy

The MCP server receives only the requests your assistant makes to its tools. The skill's design and check steps run on your computer. See the [privacy policy](https://engineersprototype.com/privacy/) and [terms](https://engineersprototype.com/terms/).

## Licence

Apache-2.0. The part data from KiCad and Digi-Key is CC BY-SA 4.0, and three.js is MIT. Their notices are in [`skills/circuit-build-manual/library`](skills/circuit-build-manual/library) and [`assets/vendor`](skills/circuit-build-manual/assets/vendor).

## Help

[Open an issue](https://github.com/Real-Engineers/engineersprototype-plugin/issues). Issues are public, so leave out personal details.
