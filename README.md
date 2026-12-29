<div align="center">

<img src="assets/icon.png" width="88" alt="">

# EngineersPrototype

**Your AI assistant plans the circuit. You get a 3D guide that places one part at a time.**

[![Licence: Apache 2.0](https://img.shields.io/badge/licence-Apache_2.0-101e2a)](LICENSE)
[![Claude Code plugin](https://img.shields.io/badge/Claude_Code-plugin-FECA16?labelColor=101e2a)](#installation)
[![Codex plugin](https://img.shields.io/badge/Codex-plugin-FECA16?labelColor=101e2a)](#installation)
[![MCP server](https://img.shields.io/badge/MCP-remote_server-FECA16?labelColor=101e2a)](#mcp-server)

[Website](https://engineersprototype.com/) · [Browse builds](https://engineersprototype.com/builds/) · [Install](#installation) · [Get help](https://github.com/Real-Engineers/engineersprototype-plugin/issues)

<img src="docs/images/guide.gif" width="100%" alt="A 3D guide for a 555 LED blinker. It steps through 17 stages, from an empty perfboard to the finished circuit.">

</div>

## Features

- **Finds real parts.** Search thousands of component records with dimensions, pinouts and sources.
- **Checks the layout.** Catch shorts, open connections and parts that collide before you build.
- **Shows every step.** Follow a 3D guide that names the part and the exact holes to use.
- **Works on both boards.** Solder on perfboard, or plug into a breadboard.
- **Models what you built.** Turn photos of a finished perfboard into a 3D model.

<table>
  <tr>
    <td width="50%"><img src="docs/images/breadboard.webp" alt="Breadboard guide with the two holes for the next jumper circled in yellow"></td>
    <td width="50%"><img src="docs/images/part.webp" alt="NE555P timer page with its body size in millimetres and its eight-pin pinout"></td>
  </tr>
  <tr>
    <td><strong>Breadboard guides</strong><br>Each jumper is marked hole to hole.</td>
    <td><strong>Part records</strong><br>Body size, pinout and orientation.</td>
  </tr>
</table>

## Installation

### Claude Code

```sh
claude plugin marketplace add Real-Engineers/engineersprototype-plugin
claude plugin install engineersprototype@engineersprototype
```

Run `/mcp` in Claude Code and sign in to `engineersprototype`.

### Codex

```sh
codex plugin marketplace add Real-Engineers/engineersprototype-plugin
codex plugin add engineersprototype@engineersprototype
codex mcp login engineersprototype
```

<details>
<summary><strong>Gemini CLI, or the skill on its own</strong></summary>

```sh
# Gemini CLI
gemini extensions install https://github.com/Real-Engineers/engineersprototype-plugin

# The skill only, for other assistants
npx skills add Real-Engineers/engineersprototype-plugin
```

</details>

### Requirements

| For | You need |
| --- | --- |
| MCP server | A free [EngineersPrototype account](https://engineersprototype.com/sign-in) |
| Skill | Node.js 16 or later. No account |
| Skill screenshots | Playwright with Chrome |
| Skill photo tool | Python 3 with Pillow |

## Usage

Ask in plain words. These are good first prompts:

| Goal | Prompt |
| --- | --- |
| Look up a part | `Find a 5 mm red LED. Show its dimensions and pinout.` |
| Understand a circuit | `Explain the 555 LED blinker and what sets its blink rate.` |
| Start a project | `Copy the 555 LED blinker into my projects on a breadboard, then show me the checks.` |
| Design a board | `Design a 555 LED blinker on a 5 × 7 cm perfboard and make the 3D guide.` |
| Model a finished board | `I will attach photos of the top and underside of my perfboard. Model it in 3D.` |

## What is inside

### MCP server

The hosted server at `https://engineersprototype.com/mcp` connects your assistant to the catalogue and your saved projects. It uses OAuth, so you never paste a key.

| Area | Your assistant can |
| --- | --- |
| Catalogue | Search parts, builds and labs, and read their dimensions, pinouts and models |
| Projects | Start, check and edit a project, and restore an earlier revision |
| Pictures | Render a 3D preview, or read a photo you uploaded |
| Sharing | Propose a link to a guide. It goes live only after you approve it on the website |

### `circuit-build-manual` skill

The skill designs perfboard circuits on your own computer. It plans the layout, checks it, then writes the guide as one HTML file that opens in any browser. The guide covers both sides of the board.

<img src="docs/images/solder-side.webp" alt="The solder side of the board, with the wire route for the discharge connection listed hole by hole">

<sub>The solder side of a guide, shown on the EngineersPrototype website.</sub>

## Safety

> [!WARNING]
> Every design is a draft. A layout check does not prove that a circuit works. Use these designs for low-voltage hobby projects only, never mains wiring. Compare each part with its datasheet before you solder.

## Privacy

The MCP server receives only the requests your assistant makes to its tools. The skill's design and check steps run on your computer. Read the [privacy policy](https://engineersprototype.com/privacy/) and [terms](https://engineersprototype.com/terms/).

## Contributing

Report a bug or suggest a part in [Issues](https://github.com/Real-Engineers/engineersprototype-plugin/issues). They are public, so leave out personal details. The skill is developed in another repository and copied here, so please open an issue instead of editing `skills/`. Maintainers can follow [RELEASING.md](RELEASING.md).

## License

The plugin is available under [Apache 2.0](LICENSE). It includes part data from [KiCad](skills/circuit-build-manual/library/kicad-components.LICENSE.md) and [Digi-Key](skills/circuit-build-manual/library/digikey-components.LICENSE.md) under CC BY-SA 4.0, and [three.js](skills/circuit-build-manual/assets/vendor/THREE-LICENSE.txt) under MIT.
