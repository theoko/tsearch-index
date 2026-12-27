// Runs trial/crawl.py where Python has DuckDB, which reads the parts that it needs of a table on another host.
import { spawnSync } from 'node:child_process';
const run = (c, a) => { const r = spawnSync(c, a, { stdio: 'inherit' }); if (r.status) process.exit(r.status || 1); }; run('pip', ['install', '-q', 'duckdb']); run('python3', ['trial/crawl.py', ...process.argv.slice(2)]);
