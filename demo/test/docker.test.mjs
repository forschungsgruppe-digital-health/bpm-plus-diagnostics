// Static checks of the Docker setup of the demo. They need no Docker.
//
// - The image is built in two stages. The served image holds the build only.
// - The web server runs without root rights.
// - `docker compose up --build` works from the repository root and serves the
//   demo on the host port 8080 of this computer.
// - The served page may load nothing from another host.
//
// docs/demo.md describes how the real container was checked.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const demoDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rootDir = path.resolve(demoDir, '..');

const read = (...segments) => readFile(path.join(rootDir, ...segments), 'utf8');

// The instructions of a Dockerfile without comments and line continuations.
function instructions(dockerfile) {
  return dockerfile
    .replace(/\\\n/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
}

test('the image is built with Node 24 and served by a web server without Node', async () => {
  const lines = instructions(await read('demo', 'Dockerfile'));

  const stages = lines.filter((line) => line.startsWith('FROM '));

  assert.equal(stages.length, 2);
  assert.match(stages[0], /^FROM node:24(-[a-z0-9.-]+)? AS build$/);
  assert.match(stages[1], /^FROM nginxinc\/nginx-unprivileged:\d+\.\d+(-[a-z0-9.-]+)?$/);

  // The last stage takes the static build from the first one and nothing else.
  const served = lines.slice(lines.indexOf(stages[1]) + 1);

  assert.deepEqual(served.filter((line) => line.startsWith('COPY ')), [
    'COPY demo/nginx.conf /etc/nginx/conf.d/default.conf',
    'COPY --from=build /app/demo/dist/ /usr/share/nginx/html/'
  ]);
  assert.equal(served.some((line) => line.startsWith('RUN ')), false, 'the served image runs no build step');
});

test('the build installs from the lock file and runs no install script', async () => {
  const lines = instructions(await read('demo', 'Dockerfile'));

  const installs = lines.filter((line) => /^RUN npm (ci|install|i)\b/.test(line));

  assert.equal(installs.length, 1);
  assert.match(installs[0], /^RUN npm ci\b/);
  assert.match(installs[0], /--ignore-scripts\b/);

  // The manifests are copied before the sources, so the install layer is reused.
  const copies = lines.filter((line) => line.startsWith('COPY ') && !line.includes('--from='));

  assert.deepEqual(copies.slice(0, 2), [ 'COPY package.json package-lock.json ./', 'COPY demo/package.json demo/' ]);
  assert.ok(lines.indexOf(installs[0]) < lines.indexOf('COPY src/ src/'));
  assert.ok(lines.includes('RUN npm --prefix demo run build'));
});

test('the web server runs without root rights on the port 8080', async () => {
  const lines = instructions(await read('demo', 'Dockerfile'));

  const users = lines.filter((line) => line.startsWith('USER '));

  assert.deepEqual(users, [ 'USER 101' ]);
  assert.ok(lines.includes('EXPOSE 8080'));
  assert.ok(lines.some((line) => line.startsWith('HEALTHCHECK ') && line.includes('http://127.0.0.1:8080/')));

  const conf = await read('demo', 'nginx.conf');

  assert.match(conf, /^\s*listen 8080;$/m);
  assert.match(conf, /^\s*root \/usr\/share\/nginx\/html;$/m);
});

test('the served page may load nothing from another host', async () => {
  const conf = await read('demo', 'nginx.conf');

  const [ , policy ] = /add_header Content-Security-Policy "([^"]+)" always;/.exec(conf) || [];

  assert.ok(policy, 'the server sends a content security policy');
  assert.match(policy, /^default-src 'self';/);

  // Every source is the page itself, a data URL or a keyword. No host is named.
  for (const directive of policy.split(';').map((part) => part.trim())) {
    const [ name, ...sources ] = directive.split(/\s+/);

    for (const source of sources) {
      assert.match(source, /^('self'|'none'|'unsafe-inline'|data:)$/, `${name} allows ${source}`);
    }
  }

  // The policy covers every answer. A location with its own header would drop it.
  assert.equal(conf.match(/add_header /g).length, conf.match(/^ {2}add_header /gm).length);
});

test('docker compose builds from the repository root and serves on the host port 8080', async () => {
  const compose = await read('compose.yaml');

  assert.match(compose, /^ {4}build:\n {6}context: \.\n {6}dockerfile: demo\/Dockerfile$/m);

  const ports = [ ...compose.matchAll(/^ {6}- "([^"]+)"$/gm) ].map(([ , port ]) => port);

  // Reachable from this computer only. 8080 is the default host port.
  assert.deepEqual(ports, [ '127.0.0.1:${DEMO_PORT:-8080}:8080' ]);

  // A fixed image name would be shared by every project name.
  assert.doesNotMatch(compose, /^\s*image:/m);

  assert.match(compose, /^ {4}read_only: true$/m);
  assert.match(compose, /^ {4}cap_drop:\n {6}- ALL$/m);
  assert.match(compose, /^ {6}- no-new-privileges:true$/m);
});

test('the build context holds only what the build of the demo reads', async () => {
  const rules = (await read('.dockerignore'))
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));

  assert.equal(rules[0], '*');
  assert.deepEqual(rules.filter((rule) => rule.startsWith('!')), [ '!package.json', '!package-lock.json', '!src', '!demo' ]);
  assert.ok(rules.includes('**/node_modules'));
  assert.ok(rules.includes('**/dist'));
});

test('the guide names the command and the address', async () => {
  const guide = await read('docs', 'demo.md');

  assert.match(guide, /^docker compose up --build\b/m);
  assert.match(guide, /^docker compose down\b/m);
  assert.ok(guide.includes('http://localhost:8080/'));
  assert.ok(guide.includes('`compose.yaml`'));
  assert.ok(guide.includes('--url http://localhost:8080/'));
});
