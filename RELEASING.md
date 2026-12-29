# Releasing

The skill is developed in the private `engineersprototype` repository. Do not edit the copy here.

1. Copy the skill: `rsync -a --delete ../engineersprototype/.claude/skills/circuit-build-manual/ skills/circuit-build-manual/`
2. Raise `version` in `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`, `.cursor-plugin/plugin.json` and `gemini-extension.json`. Update `release_notes` in the Codex file.
3. Run `claude plugin validate . --profile directory --strict`.
4. Commit with a [Conventional Commits](https://www.conventionalcommits.org) message, such as `feat: update the skill to 1.1.0`, and push. The Claude directory picks up the commit.
5. For OpenAI, run `git archive --format=zip -o engineersprototype.zip HEAD` and upload it at https://platform.openai.com/plugins.
