# Setting up your home with an AI assistant

A Homeslice house is short, readable [YAML](yaml.md) with clear errors, so an AI assistant
can draw the house from a photo or sketch of your floor plan, or change it for you. It needs
the format and your Home Assistant's floors, areas and devices; Homeslice provides both,
checks what the assistant wrote with the editor's rules, and keeps the previous version so
any save can be undone (editor → ⚙ → *Restore the version from …*).

The guide the assistants get is
[`custom_components/homeslice/guide.md`](../custom_components/homeslice/guide.md); served
by Home Assistant, it also lists your real floors, areas and entities.

## Any chat assistant (ChatGPT, Claude, Gemini…)

Editor → ⚙ → *Copy prompt for an AI assistant*. Paste it into the chat with your floor
plan, paste the answer into *Replace the house with this YAML*, and if it has mistakes,
*Copy errors for the assistant* gives them back to it.

## Home Assistant's own assistant (LLM API)

There are four tools: `homeslice__get_guide`, `homeslice__get_house`,
`homeslice__validate_house` and `homeslice__save_house` (saving needs an administrator).
A conversation agent (OpenAI, Anthropic, Google, Ollama…) gets them in one of two ways:

- **Home Assistant 2026.11 or later, as an administrator:** they come with Home Assistant's
  own API **Home Assistant** (for managing Home Assistant), so an agent that has it needs
  nothing more.
- **Any version, any user:** add the API **Homeslice** in the agent's settings, next to
  *Device control* (*Assist* before 2026.11). Users who aren't administrators can read and
  check houses but not save them.

An agent with both APIs gets each tool once. Home Assistant's *Device control* API, for
running devices, doesn't get them.

## External assistants over MCP (Claude Code, Claude Desktop, Cursor…)

Add Home Assistant's **MCP Server** integration and pick the *Homeslice* API (or, for an
administrator, *Home Assistant*) there; the assistant connects with a long-lived access
token and gets the same tools. With MCP Server's *Read-only* option (2026.11+) it gets only
the three that read: the guide, the house and the check.

## Scripts and assistants without MCP (HTTP API)

The HTTP API, with a long-lived access token (`Authorization: Bearer …`):

```sh
curl -H "Authorization: Bearer $TOKEN" http://homeassistant:8123/api/homeslice/guide            # the guide with your floors, areas, entities
curl -H "Authorization: Bearer $TOKEN" http://homeassistant:8123/api/homeslice/houses/home      # the house as YAML
curl -X POST --data-binary @home.yaml -H "Authorization: Bearer $TOKEN" http://homeassistant:8123/api/homeslice/validate
curl -X PUT  --data-binary @home.yaml -H "Authorization: Bearer $TOKEN" http://homeassistant:8123/api/homeslice/houses/home   # admins
curl -X POST -H "Authorization: Bearer $TOKEN" http://homeassistant:8123/api/homeslice/houses/home/restore                     # admins
curl -H "Authorization: Bearer $TOKEN" -o homeslice.zip http://homeassistant:8123/api/homeslice/backup                         # admins: everything, with photos
```

## Coding assistants working on Homeslice itself

[AGENTS.md](../AGENTS.md) describes the code, its rules and step-by-step recipes; coding
assistants read it on their own.
