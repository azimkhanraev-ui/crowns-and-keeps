---
title: Privacy
description: The site and the game collect no personal data and use no cookies or trackers.
---

In short: **we collect nothing about you.**

## The site

- There are no analytics, counters, ads or third-party trackers, and no cookies.
- Fonts, scripts and images load only from this site. There are no third-party CDNs.
- The only thing the site stores in your browser is your theme choice (light or dark) in `localStorage`. It never leaves your computer.
- The site host (GitHub Pages) may keep standard technical logs, such as IP addresses. The host keeps those logs, not us, and they are covered by GitHub's privacy policy.
- Game files are downloaded from GitHub Releases and are covered by GitHub's terms.

## The game

- Single-player games and settings are stored only on your side: in the browser (`localStorage`) or in files you save yourself.
- When it starts, the desktop version contacts GitHub once to check for updates. No data about you is sent.
- **Online play.** The game is run by the computer of the player who created the room (the host). The host receives your name and your moves, only what the game needs.
- To find the host by room code, the game connects to the open [PeerJS](https://peerjs.com) service (`0.peerjs.com`). Setting up the direct connection uses a Google STUN server. If a direct connection is impossible, the data goes through a PeerJS TURN relay. These services see your IP address and the room code, but not your moves or game data: the connection between players is encrypted (WebRTC, DTLS).
- Other players in the room learn your IP address; this is how any direct connection works.
- If you set a dedicated server in Settings, that server runs the game, and its owner is responsible for its rules.
- Until you open the Online section, the game connects nowhere.

## Questions

Ask them in the [GitHub issues](https://github.com/azimkhanraev-ui/crowns-and-keeps/issues).
