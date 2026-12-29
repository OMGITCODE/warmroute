// Run with Node 22+. The CLI generates its own compatible workspace and local passwords.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, 'runtime');
const project = join(root, 'warmroute');
const server = join(project, 'warmroute_server');
const frontend = join(here, '..', 'frontend');
const args = new Set(process.argv.slice(2));
if ([...args].filter(a=>['--launch','--deploy','--start'].includes(a)).length>1 ||
    (args.has('--backend-only') && args.size>1)) throw Error('Choose one mode');
const cloud = join(server,'.scloudignore');
function run(cwd, tool, words, env = {}) {
  console.log('>', tool, ...words);
  const result = spawnSync(tool, words, {
    cwd, stdio: 'inherit', shell: process.platform === 'win32',
    env: { ...process.env, ...env }
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
const pod = (...words) => run(server, 'serverpod', ['--no-analytics', ...words]);
mkdirSync(root, {recursive:true});
const fresh = !existsSync(join(server, 'pubspec.yaml'));
if (fresh) {
  run(root, 'serverpod', ['--no-analytics','create','warmroute','--no-interactive',
    '--template','server','--database','--no-redis','--no-auth','--website','--no-webapp','--ide','none']);
  // Only replace the template's brand-new migrations. Preserve existing workspaces.
  const migrations = join(server, 'migrations');
  renameSync(migrations, join(root, 'template-migrations-' + Date.now()));
  cpSync(join(here, 'migrations'), migrations, {recursive:true});
  cpSync(join(here, 'dispatch-schema.txt'), join(root, 'dispatch-schema.txt'));
}
if (!existsSync(join(server, 'config', 'development.yaml'))) {
  throw Error('Incomplete workspace. Check the Serverpod CLI version and create output.');
}
cpSync(join(here, 'lib'), join(server, 'lib'), { recursive:true });
cpSync(join(here, 'test'), join(server, 'test'), { recursive:true });
// 3.9 returns List<T?> for every array. Serverpod 4.2's schema analyser
// expects List<String> and List<bool> when reading PostgreSQL indexes.
if (!/^  postgres: ['"]?3\.8\.0['"]?\s*$/m.test(readFileSync(join(server,'pubspec.yaml'),'utf8'))) {
  run(server,'dart',['pub','add','postgres:3.8.0']);
} else {
  run(server, 'dart', ['pub','get']);
}
pod('generate');
const marker = join(root, 'dispatch-schema.txt');
const schema = readFileSync(join(here,'lib','src','dispatch_room.spy.yaml'), 'utf8');
if (!existsSync(marker) || readFileSync(marker,'utf8') !== schema) {
  if (args.has('--release')) throw Error('Review and commit the dispatch migration and schema before deploying.');
  pod('create-migration','--tag','dispatch');
  writeFileSync(marker, schema);
}
run(server, 'dart', ['analyze','--no-fatal-warnings','lib','test/dispatch_test.dart']);
run(server, 'dart', ['test','test/dispatch_test.dart']);
if (!args.has('--backend-only')) {
  run(frontend, 'npm', ['ci']);
  run(frontend, 'npm', ['run','build'], { VITE_SERVERPOD:'1', VITE_API_URL:'', VITE_WS_URL:'', VITE_CELLS:'{}', VITE_LOCATION_API_KEY:'' });
  // The stock template ignores web/app (Flutter). Use our own React directory.
  const site = join(server,'web','warmroute');
  cpSync(join(frontend,'dist'), site, {recursive:true});
  const inclusion = '!web/warmroute/**';
  const previous = existsSync(cloud) ? readFileSync(cloud, 'utf8') : '';
  if (!previous.includes(inclusion)) {
    writeFileSync(cloud, previous + '\n!web/\n!web/warmroute/\n' + inclusion + '\nconfig/passwords.yaml\n.serverpod/\n');
  }
}
console.log('Workspace ready:', server);
if (args.has('--inspect')) pod('cloud','deploy','--wet-run','--show-files');
if (args.has('--start')) pod('start','--no-tui');
if (args.has('--launch')) pod('cloud','launch');
if (args.has('--deploy')) pod('cloud','deploy');
