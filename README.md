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
npm run dev       # the app and its rooms, on http://localhost:5173
npm run dev:lan   # the same, reachable from phones and tablets on this network
npm run smoke     # plays full games against the running app
npm run build     # the app and its rooms, as they are deployed
npm run budget    # the build's JavaScript against its size budget
npm run e2e       # browser tests against the build (E2E_URL to use another address)
```

## Layout

- `packages/platform`: room rules and the protocol, shared by server and client
- `packages/server`: the room server (Cloudflare Workers and Durable Objects)
- `packages/web`: the web app
- `packages/ui`: the game UI contract, themes and shared components
- `games/*`: one package per game: its rules, and its table view under `src/ui`

## Deployment

Every push to `main` runs the checks and the browser tests. When both pass, the build they tested goes live on Cloudflare and plays a game there. Pull requests from this repository also get a test address with rooms of their own, linked from the pull request and removed when it closes. CI needs the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and the variable `APP_URL`: the live address, which `packages/server/cloudflare.config.ts` sets. To change that address, the token also needs to edit Workers Routes for the domain.

To go back to an earlier version, in `packages/web`:

```sh
npx cf workers versions list --worker owlgames
npx cf workers deployments create --worker owlgames --strategy percentage \
  --versions '[{"version_id":"<id>","percentage":100}]'
```

A game saved under different rules than the version now running ends cleanly, either way.
