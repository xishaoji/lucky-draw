// 页面脚本检查：抽出 public/*.html 里的内联脚本和 public/*.js，用 ESLint 查未定义变量等低级错误
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path');
const { ESLint } = require('eslint');
const PUB = path.join(__dirname, '..', 'public');
const eslint = new ESLint({ useEslintrc: false, overrideConfig: {
  env: { browser: true, es2022: true }, parserOptions: { ecmaVersion: 2022 },
  globals: { AutoAvatar: 'readonly', NameCard: 'readonly', Music: 'readonly', module: 'readonly', globalThis: 'readonly' },
  rules: { 'no-undef': 'error', 'no-dupe-keys': 'error', 'no-unreachable': 'error', 'no-const-assign': 'error', 'no-redeclare': ['error', { builtinGlobals: false }] },
} });
test('页面脚本没有未定义变量', async () => {
  const problems = [];
  for (const f of fs.readdirSync(PUB)) {
    let code;
    if (f.endsWith('.html')) code = [...fs.readFileSync(path.join(PUB, f), 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n');
    else if (f.endsWith('.js')) code = fs.readFileSync(path.join(PUB, f), 'utf8');
    else continue;
    if (!code.trim()) continue;
    for (const r of await eslint.lintText(code, { filePath: f })) for (const m of r.messages) if (m.severity === 2) problems.push(`${f}:${m.line} ${m.message}`);
  }
  assert.deepStrictEqual(problems, []);
});
