---
title: About
description: Who makes Crowns and Keeps, how the game is built and how to help.
---

Crowns and Keeps is a turn-based medieval 4X strategy game: explore, expand, develop, wage war and negotiate. It has nine kingdoms, each with its own strengths, a unique unit and a royal edict.

## How it is built

- All game logic is a deterministic TypeScript core. The same game with the same seed always plays out the same way, and a server can verify every move.
- The map is drawn with WebGL (PixiJS) and the interface is built with Preact. Game calculations run in a separate thread, so the interface never freezes.
- All art is procedural: the map, coats of arms and icons are drawn by code. The game contains no third-party images.
- The desktop versions are built with Tauri and weigh only a few megabytes.
- Balance values live in data files, and the encyclopedia on this site is built from the same files.

## Source code

The code is open on [GitHub](https://github.com/azimkhanraev-ui/crowns-and-keeps), where you can also [report a bug or suggest an idea](https://github.com/azimkhanraev-ui/crowns-and-keeps/issues).

## Fonts

EB Garamond and Cormorant SC are licensed under the SIL Open Font License 1.1 and are served from this site.
