# mh-tabletop

OwlGames: card and board games to play online with friends, in the browser.

## Development

Requires Node 26 and npm 12 (see `devEngines` in `package.json`).

```bash
npm install
npx playwright install chromium webkit   # once, for the browser tests
npm run check                            # format, lint, types, tests
```

```bash
npm run dev       # the app and its rooms, on http://localhost:5173
npm run dev:lan   # the same, reachable from phones and tablets on this network
npm run smoke     # plays full games against the running app
npm run build     # the app and its rooms, as they are deployed
```

## Layout

- `packages/platform`: room rules and the protocol, shared by server and client
- `packages/server`: the room server (Cloudflare Workers and Durable Objects)
- `packages/web`: the web app
- `packages/ui`: the game UI contract, themes and shared components
- `games/*`: one package per game: its rules, and its table view under `src/ui`
