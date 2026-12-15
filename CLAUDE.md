# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Claude Code notes

- Shared project instructions (overview, commands, architecture, process rules, and domain vocabulary) live in `AGENTS.md` and are imported above via `@AGENTS.md`. Add tool-neutral guidance to `AGENTS.md`, not here.
- Claude Code task notes for deferred or multi-session work live under `.claude/tasks/`.
- Claude Code does not automatically load `.cursor/` configuration:
  - Project openEHR and workflow skills are vendored under `.cursor/skills/` and can be read directly when relevant (e.g. `archetype-authoring`, `template-authoring`, `aql-query`, `openehr-assistant`).
  - Reference MCP server URLs (`openehr-assistant`, `deepwiki`, `context7`) are listed in `.cursor/mcp.json` if you need to configure them in Claude Code.
