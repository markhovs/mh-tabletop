# mh-tabletop

OwlGames: card and board games to play online with friends, in the browser, at [games.markhovs.com](https://games.markhovs.com).

## Development

Requires Node 26 and npm 12 (see `devEngines` in `package.json`).

```bash
npm install
npx playwright install chromium webkit   # once, for the browser tests
npm run check                            # format, lint, types, tests
```

```bash
npm run dev       # room server on :8787, web app on :5173
npm run dev:lan   # the same, reachable from phones and tablets on this network
npm run smoke     # plays a full game against a running room server
```

## Layout

- `packages/platform`: room rules and the protocol, shared by server and client
- `packages/server`: the room server (Cloudflare Workers and Durable Objects)
- `packages/web`: the web app
- `packages/ui`: the game UI contract, themes and shared components
- `games/*`: one package per game: its rules, and its table view under `src/ui`
