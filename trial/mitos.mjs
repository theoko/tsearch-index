// Some pages of the register of procedures as they are, to see what they say. Usage: node trial/mitos.mjs <titles, with |>
import { Register } from '../src/mitos.mjs'; const R = new Register(); for (const t of process.argv.slice(2).join(' ').split('|')) console.log(`\n#### ${t}\n${(await R.text(t))?.replace(/\n/g, '\n  ')}`);
