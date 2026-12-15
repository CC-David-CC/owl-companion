import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';
import {setImmediate as settle} from 'node:timers/promises';
import {OwlSession} from '../src/model/owlSession.ts';
import {encodeSave} from '../src/model/save.ts';

// Run the view's bundler-style imports directly in Node 24.
const view = new URL('../src/view/run.ts', import.meta.url);
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL === view.href && specifier.startsWith('.') && specifier.endsWith('.js')) {
      specifier = specifier.slice(0, -3) + '.ts';
    }
    return next(specifier, context);
  },
});
const {startView} = await import(view);
hooks.deregister();

// Only model the controls used by the real view. No frames, audio or disk writes.
async function mount(t, save, launch = false) {
  const doc = new EventTarget();
  const nodes = [];
  doc.createElement = tag => {
    const node = Object.assign(new EventTarget(), {
      ownerDocument: doc, isConnected: true, value: '',
      setAttribute(key, value) { this[key] = value; },
      append(child) { if (tag === 'select' && !this.value) this.value = child.value; },
      closest() { return null; }, getContext() { return null; },
      prepend() {}, replaceChildren() {}, remove() {},
    });
    nodes.push(node);
    return node;
  };
  Object.assign(globalThis, {
    window: new EventTarget(), ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
  });
  let handle;
  t.after(() => {
    handle?.dispose();
    for (const k of ['window', 'ResizeObserver', 'requestAnimationFrame', 'cancelAnimationFrame']) delete globalThis[k];
  });
  const owner = 'fixture', path = '/Owl Companion.game.json';
  const identity = {public: {kind: 'anonymous', sub: owner}};
  const files = {
    temporary: true, save,
    async read() { return {data: new TextEncoder().encode(this.save), version: '1'}; },
    async write(name, data, version) {
      assert.deepEqual([name, version], [path, '1']);
      this.written = data;
      return {version: '2'};
    },
  };
  const host = {
    w: launch ? {launchContext: {version: 1, storage: 'mirror', path, owner}} : {},
    session: () => identity,
    storage: {
      signedInSubject: () => null, workspaceOwner: () => owner, pickFile: async () => path,
      workspaceMirrorContext: async () => ({owner, storage: 'temporary', files, valid: () => true, path: p => p}),
    },
  };
  handle = await startView(doc.createElement('div'), new AbortController().signal, host);
  await settle();
  const find = label => nodes.findLast(node => node['aria-label'] === label);
  return {
    files, find,
    prompt: () => nodes.findLast(node => node.className === 'owl-prompt').textContent,
    status: nodes.find(node => node.className === 'owl-status'),
    settings: () => [find('Activity').value, find('Difficulty').value],
    async press(label) { find(label).dispatchEvent(new Event('click')); await settle(); },
  };
}

test('Open restores completed Match level 3, preserves the save and continues the same activity', async t => {
  const owl = new OwlSession('match');
  owl.startActivity('match', 3);
  owl.choose(owl.match.target);
  assert.equal(owl.totalScore, 15);
  const save = encodeSave(owl);
  const ui = await mount(t, save);
  assert.deepEqual(ui.settings(), ['blink', '1']);
  await ui.press('Open');
  assert.match(ui.status.textContent, /loaded and paused/);
  assert.deepEqual(ui.settings(), ['match', '3']);
  await ui.press('Save');
  assert.equal(ui.files.written, save);
  await ui.press('Resume');
  await ui.press('Next round');
  const [, face] = /^Choose the (Calm|Focused|Happy) face\.$/.exec(ui.prompt());
  await ui.press(face);
  assert.equal(ui.prompt(), 'Round complete. Score: 30.');
  assert.deepEqual(ui.settings(), ['match', '3']);
});

test('File launch restores Firefly level 5 without overwriting later choices on refresh or invalid Open', async t => {
  const owl = new OwlSession('firefly');
  owl.startActivity('firefly', 5);
  const ui = await mount(t, encodeSave(owl), true);
  assert.match(ui.status.textContent, /loaded and paused/);
  assert.deepEqual(ui.settings(), ['firefly', '5']);
  ui.find('Activity').value = 'match';
  ui.find('Difficulty').value = '2';
  ui.files.save = 'not JSON';
  await ui.press('Open');
  assert.match(ui.status.textContent, /Could not open/);
  assert.deepEqual(ui.settings(), ['match', '2']);
  ui.files.save = encodeSave(new OwlSession('menu'));
  await ui.press('Open');
  assert.match(ui.status.textContent, /loaded and paused/);
  assert.deepEqual(ui.settings(), ['blink', '1']);
});
