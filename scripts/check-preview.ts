import { createHash, hash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { Agent, get, type IncomingMessage } from 'node:http';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../web/', import.meta.url));
const dist = join(web, 'dist');
const model = 'family/pine.glb';
const rebuild = 'Uruchom npm run build, a następnie ponownie npm run demo.';
const agent = new Agent({ keepAlive: true });

function files(root: string) {
  return readdirSync(root, { withFileTypes: true, recursive: true })
    .filter(entry => entry.isFile())
    .map(entry => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .filter(name => !name.split('/').some(part => part.startsWith('.')))
    .sort();
}

function portNumber(args: string[]) {
  if (!args.length) return 3217;
  const [option, value] = args;
  if (args.length !== 2 || option !== '--port' || !value || !/^[1-9]\d{0,4}$/.test(value) || Number(value) > 65535) {
    throw new Error('Podaj port od 1 do 65535, np. npm run check:preview -- --port 3235.');
  }
  return Number(value);
}

// Paths come only from the compiled bundle. No proxy, cookies, HTML link traversal or redirects.
async function served(port: number, name: string, size: number, signal: AbortSignal) {
  const path = name === 'index.html' ? '/' : '/' + name.split('/').map(encodeURIComponent).join('/');
  const reply = await new Promise<IncomingMessage>((resolve, reject) => {
    get({ host: '127.0.0.1', port, path, agent, signal }, resolve).on('error', reject);
  });
  if (reply.statusCode !== 200) {
    reply.destroy();
    throw new Error(name + ' · HTTP ' + reply.statusCode + '. Uruchom ponownie podgląd.');
  }
  const digest = createHash('sha256');
  let bytes = 0;
  for await (const chunk of reply as AsyncIterable<Buffer>) {
    bytes += chunk.length;
    if (bytes > size) throw new Error('Podgląd zwraca większy plik ' + name + '. Uruchom ponownie podgląd.');
    digest.update(chunk);
  }
  return digest.digest('hex');
}

async function check(port: number) {
  const index = join(dist, 'index.html');
  if (!existsSync(index)) throw new Error('Brakuje web/dist/index.html. ' + rebuild);
  const built = statSync(index).mtimeMs;
  for (const name of ['index.html', 'vite.config.ts']) {
    const source = join(web, name);
    if (existsSync(source) && statSync(source).mtimeMs > built) {
      throw new Error('Plik web/' + name + ' jest nowszy niż kompilacja. ' + rebuild);
    }
  }
  for (const dir of ['src', 'public']) {
    const root = join(web, dir);
    if (existsSync(root) && files(root).some(name => statSync(join(root, name)).mtimeMs > built)) {
      throw new Error('Pliki web/' + dir + ' są nowsze niż kompilacja. ' + rebuild);
    }
  }
  // Match api/site.ts. A bundled license without a served MIME type is intentionally skipped.
  const names = files(dist).filter(name => !/^api\//i.test(name)
    && /\.(html|css|js|json|txt|svg|png|webp|avif|jpg|woff2|mp3|glb|gltf)$/.test(name));
  if (!names.includes(model)) throw new Error('Brakuje ' + model + '. ' + rebuild);
  for (const [, ref] of readFileSync(index, 'utf8').matchAll(/(?:src|href)=["']\/(assets\/[^"']+)["']/g)) {
    if (!names.includes(ref!)) throw new Error('Brakuje pliku wskazanego przez index.html. ' + rebuild);
  }
  // Hash both normalized paths and raw bytes in deterministic order on Windows and macOS.
  const bundle = createHash('sha256');
  const short = (digest: string) => digest.slice(0, 12);
  const signal = AbortSignal.timeout(8000);
  let glb = '';
  for (const name of names) {
    const data = readFileSync(join(dist, name));
    const local = hash('sha256', data);
    const remote = await served(port, name, data.length, signal);
    if (remote !== local) {
      throw new Error(name + ' różni się. Dysk ' + short(local) + ', podgląd ' + short(remote) + '. Uruchom ponownie podgląd.');
    }
    bundle.update(name + '\0' + local + '\n');
    if (name === model) glb = short(local);
  }
  console.log('Podgląd 127.0.0.1:' + port + ' zgodny z web/dist · pliki ' + names.length);
  console.log('SHA-256 · zestaw ' + short(bundle.digest('hex')) + ' · GLB ' + glb);
}

try {
  await check(portNumber(process.argv.slice(2)));
} catch (error) {
  const message = error instanceof Error && !('code' in error) ? error.message
    : 'Sprawdź kompilację i uruchomiony port podglądu.';
  console.error('Nie udało się potwierdzić wersji. ' + message);
  process.exitCode = 1;
} finally {
  agent.destroy();
}
