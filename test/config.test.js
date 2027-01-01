const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { pathToFileURL } = require('node:url');
const config = require('../src/config.js');

// Publishing plugins verify credentials even during dry runs.
const plugins = config.plugins.filter(plugin => [
  '@semantic-release/commit-analyzer',
  '@semantic-release/release-notes-generator'
].includes(Array.isArray(plugin) ? plugin[0] : plugin));

for (const [message, section] of [
  ['chore(deps): update dependencies', 'Miscellaneous Chores'],
  ['refactor: simplify a function', 'Code Refactoring']
]) {
  test(`dry run for ${message}`, async t => {
    const { default: semanticRelease } = await import('semantic-release');
    const cwd = mkdtempSync(join(tmpdir(), 'release-config-'));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));

    const env = {
      PATH: process.env.PATH,
      HOME: cwd,
      GIT_ALLOW_PROTOCOL: 'file'
    };
    const git = (...args) =>
      execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();
    git('init', '--initial-branch=main');
    git('config', 'user.name', 'Test');
    git('config', 'user.email', 'test@example.com');
    git('commit', '--allow-empty', '-m', 'feat: initial version');
    git('tag', 'v1.0.0');
    git('commit', '--allow-empty', '-m', message);
    git('clone', '--quiet', '--bare', '.', 'remote.git');

    const result = await semanticRelease({
      ...config,
      plugins,
      repositoryUrl: pathToFileURL(join(cwd, 'remote.git')).href,
      dryRun: true,
      ci: false
    }, { cwd, env });

    assert.equal(result.nextRelease.version, '1.0.1');
    assert.ok(result.nextRelease.notes.includes(section));
    assert.equal(git('tag'), 'v1.0.0');
    assert.equal(git('--git-dir=remote.git', 'tag'), 'v1.0.0');
  });
}
