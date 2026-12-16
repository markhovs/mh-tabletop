/**
 * Runs the room server and the web app for other devices on this network,
 * such as a phone or tablet: both listen on this machine's network address,
 * the web app talks to the room server there, and the room server accepts
 * that origin (in development only; see packages/server/cloudflare.config.ts).
 *
 *   npm run dev:lan                     # picks the first network address
 *   LAN_IP=192.168.1.20 npm run dev:lan # or name it
 */
import { spawn } from 'node:child_process';
import { networkInterfaces } from 'node:os';

function lanAddress(): string {
  if (process.env.LAN_IP) return process.env.LAN_IP;
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) return entry.address;
    }
  }
  throw new Error('No network address found; set LAN_IP.');
}

const ip = lanAddress();
const web = `http://${ip}:5173`;
console.log(`\nOpen ${web} on your phone or tablet (same network).\n`);

const child = spawn(
  'npx',
  [
    'concurrently',
    '--names',
    'rooms,web',
    '--prefix-colors',
    'yellow,cyan',
    '--kill-others',
    '"npm run dev -w @mh-tabletop/server -- --host"',
    '"npm run dev -w @mh-tabletop/web -- --host"',
  ],
  {
    stdio: 'inherit',
    // npx is a script on Windows; the arguments above are fixed strings.
    shell: true,
    env: { ...process.env, DEV_ORIGINS: web, VITE_ROOMS_URL: `http://${ip}:8787` },
  },
);
child.on('exit', (code) => process.exit(code ?? 0));
