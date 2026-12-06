import fs from 'node:fs';
import prettier from 'prettier';
import { z } from 'zod';
import { ERA_ROMAN } from '../packages/shared/src/data/eras';
import { CIVS } from '../packages/shared/src/data/civs';
import { CivSchema } from '../packages/shared/src/data/civSchema';
import { allIssues, pickReport } from '../packages/shared/src/data/civValidate';
import { withDocs } from '../packages/shared/src/data/civDocs';

/**
 * npm run civs — проверка данных держав (схема, бюджет, формулы, пики),
 * обновление справочника в docs/CIVS.md и JSON-схемы для редактора.
 * С флагом --check только проверяет и падает, если справочник устарел (для CI и сборки).
 */
const check = process.argv.includes('--check');
const dir = 'packages/shared/src/data/civs';
const errs: string[] = [];
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'civ.schema.json')) {
  const r = CivSchema.safeParse(JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')));
  if (!r.success) errs.push(...r.error.issues.map((i) => `${f}: ${i.path.join('.')} — ${i.message}`));
}
errs.push(...allIssues(CIVS));

const r1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
console.log('держава/правитель'.padEnd(34) + 'бюджет  сила по эпохам I–VI');
for (const c of CIVS)
  for (const l of c.leaders) {
    const r = pickReport({ civ: c, leader: l });
    console.log(
      `${(c.id + '/' + l.id).padEnd(34)}${r1(r.total).padStart(6)}  ${r.curve.map((v) => r1(v).padStart(4)).join(' ')}` +
        `  пик ${r.peak.map((e) => ERA_ROMAN[e]).join(',')}`,
    );
  }

const schemaFile = `${dir}/civ.schema.json`;
const fmt = async (text: string, file: string) =>
  prettier.format(text, { ...(await prettier.resolveConfig(file)), filepath: file });
const schema = await fmt(
  JSON.stringify(z.toJSONSchema(CivSchema, { io: 'input', unrepresentable: 'any' })),
  schemaFile,
);
const docsFile = 'docs/CIVS.md';
const docs = await fmt(withDocs(fs.readFileSync(docsFile, 'utf8'), CIVS), docsFile);

if (check) {
  if (fs.readFileSync(docsFile, 'utf8') !== docs)
    errs.push('справочник в docs/CIVS.md устарел — запустите npm run civs');
  if (!fs.existsSync(schemaFile) || fs.readFileSync(schemaFile, 'utf8') !== schema)
    errs.push('civ.schema.json устарел — запустите npm run civs');
} else {
  fs.writeFileSync(docsFile, docs);
  fs.writeFileSync(schemaFile, schema);
}
if (errs.length) {
  console.error('\nОшибки:\n- ' + errs.join('\n- '));
  process.exit(1);
}
console.log(`\nданные держав в порядке${check ? '' : '; справочник и схема обновлены'}`);
