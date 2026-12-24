# Meanwhile, on a Wednesday

**Four lives. One city. Twenty-four hours.**

[Play in your browser](https://olgaiv39.github.io/advent-of-slop-19-your-own-sims/) · [Advent of AI Slop, Day 19](https://advent-of-slop.quesma.com/day/19/)

Follow four fictional Warsaw neighbours through Wednesday, 16 December 2026. Choose anyone in the cast and give them a task, or watch all four decide for themselves. Open the City overview for their current whereabouts. A full normal-speed day takes five minutes and fifty seconds. The browser saves progress locally and pauses play when the tab is hidden.

Inside an apartment, click a piece of furniture or queue an activity from the sidebar. Use **Stay home today** to keep a resident in their apartment for remote work, meals, reading, and evening routines. The apartment remembers dishes, cups, lights, doors, clothing, and the workspace when you switch characters or reload.

Procedural cutaways and a shared walkable floor plan keep actors, doorways, and furniture aligned. Each 160 × 200 cm bed uses the same proportions as its navigation footprint. The original illustrated city locations and their controls are still part of the day.

The seeded, minute-by-minute TypeScript model ranks activities by needs, personality, location, recent behaviour, social ties, money and time. Tasks consume game time and affect later decisions. The midnight report and its downloadable illustration use recorded gameplay events. Reading counts completed reading sessions, and time together counts shared time at public locations. The release includes the model tests and a responsive Canvas 2D stage.

## Development

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm build
node --test tests/*.test.mjs
```

## Sources and how it was made

- The [Advent starter](https://github.com/QuesmaOrg/advent-of-slop-template) supplies the badge and GitHub Pages workflow.
- The original generated scenes are kept in `public/art/`. The prompts described gouache architectural cutaways of different Warsaw apartments, a café, a shared studio, a bookshop, a gallery, and a street with a red-and-yellow Warsaw tram. Buildings and venues are interpretive illustrations. Characters and moving overlays are drawn in Canvas with system fonts.
- Built with OpenAI GPT-6 in Codex and OpenAI’s built-in image generation for the environment artwork. The image model version and exact token usage were unavailable.

## Docker

Run `docker compose up --build` to serve the production build locally. See the [Docker guide](docs/docker.md) for the port, development and validation commands.
