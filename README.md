# Commodity relationship explorer

A website that shows, from historical data, how commodities have moved in relation to each
other and around events such as Fed decisions, conflicts and OPEC cuts.
It describes history; it does not forecast.

## Layout

| Path | Owner | Contents |
|---|---|---|
| `CONTRACT.md` | user | The data format both halves agree on |
| `contract/examples/` | user | Synthetic sample data in that format |
| `backend/` | Claude Code | Python pipeline: download, compute, write `data/` |
| `data/` | Claude Code | Generated JSON read by the website |
| `frontend/` | Kimi Code | The static website |
| `CLAUDE.md` | user | Instructions Claude Code follows |
| `AGENTS.md` | user | Instructions Kimi Code follows |

## Running the two agents

Open two terminals in this folder.

```bash
# terminal 1
claude
# terminal 2
kimi
```

Give each the same first message: "Read your instruction file and CONTRACT.md, then build
your part."
