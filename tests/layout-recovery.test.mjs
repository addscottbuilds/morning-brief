import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const entry = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const bootstrap = entry.match(/<script>([\s\S]*?)<\/script>/)[1];

async function start({ registration = 'ok', response = 'silent', controlled = true, interacted = false } = {}) {
  const timers = new Map();
  const handlers = {};
  const navigations = [];
  let id = 0;
  const link = { hidden: true, addEventListener() {} };
  const navigator = { serviceWorker: {
    controller: controlled ? {
      postMessage(_message, [port]) {
        if (response === 'throws') throw new Error('Detached controller');
        if (response === 'ready') queueMicrotask(() => port.peer.onmessage({ data: 'morning-brief-edition-ready' }));
      },
    } : null,
    addEventListener() {},
    register() {
      if (registration === 'stalled') return new Promise(() => {});
      if (registration === 'rejected') return Promise.reject(new Error('Install failed'));
      if (registration === 'throws') throw new Error('Registration unavailable');
      return Promise.resolve();
    },
  } };
  const document = {
    addEventListener(name, fn) { handlers[name] = fn; },
    getElementById() { return link; },
    querySelector() { return null; },
  };
  class MessageChannel {
    constructor() {
      this.port1 = { close() {} };
      this.port2 = { peer: this.port1 };
    }
  }
  runInNewContext(bootstrap, {
    document, navigator, MessageChannel,
    location: { search: '?preview=1', hash: '#news', replace: (url) => navigations.push(url) },
    window: { addEventListener(name, fn) { handlers[name] = fn; } },
    setTimeout(fn, delay) { timers.set(++id, { fn, delay }); return id; },
    clearTimeout(timer) { timers.delete(timer); },
  });
  if (interacted) handlers.pointerdown();
  handlers.DOMContentLoaded();
  await Promise.resolve();
  await Promise.resolve();
  const advance = (limit) => {
    for (const [key, { fn, delay }] of [...timers].sort((a, b) => a[1].delay - b[1].delay)) {
      if (delay <= limit && timers.delete(key)) fn();
    }
  };
  return { link, navigations, advance };
}

for (const [label, options] of [
  ['silent old controller', {}],
  ['stalled registration', { registration: 'stalled' }],
  ['no controller', { controlled: false }],
]) {
  test(`offers a direct route with a ${label}`, async () => {
    const { link, navigations, advance } = await start(options);
    assert.equal(link.hidden, true);
    advance(3500);
    assert.equal(link.hidden, false);
    assert.equal(link.href, 'edition-v34.html?preview=1#news');
    assert.deepEqual(navigations, []);
  });
}

for (const options of [{ registration: 'rejected' }, { registration: 'throws' }, { response: 'throws' }]) {
  test(`offers recovery immediately for ${JSON.stringify(options)}`, async () => {
    const { link, navigations } = await start(options);
    assert.equal(link.hidden, false);
    assert.deepEqual(navigations, []);
  });
}

test('a ready edition opens directly without reloading the fallback URL', async () => {
  const { link, navigations, advance } = await start({ response: 'ready' });
  advance(3500);
  assert.deepEqual(navigations, ['edition-v34.html?preview=1#news']);
  assert.equal(link.hidden, true);
});

test('a ready edition does not interrupt someone using the fallback', async () => {
  const { link, navigations } = await start({ response: 'ready', interacted: true });
  assert.equal(link.hidden, false);
  assert.deepEqual(navigations, []);
});
