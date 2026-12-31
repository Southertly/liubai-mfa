// 构建后用 electron tests/accounts-view.electron.cjs 运行。只加载页面，不启动真实核心。
if (process.type === 'renderer') {
  const { contextBridge } = require('electron');
  const copies = [];
  const moves = [];
  const groups = ['甲', '乙', ''];
  const session = () => ({ ok: true, result: { locked: false } });
  const accounts = () => ({ ok: true, result: {
    groups: ['甲', '空组'],
    accounts: groups.map((group, i) => ({
      id: String(i), group, account: '示例', issuer: '服务' + i,
      color: 'blue', code: '000000', expiresAt: Date.now() + 30000,
    })),
  } });
  contextBridge.exposeInMainWorld('mfaCore', {
    connect: session, unlock: session, status: session, accounts, onDisconnected() {}, onLocked() {},
    copyCode(id) { copies.push(id); return { ok: true, result: { copied: true } }; },
    moveAccount(id, group) { groups[id] = group; moves.push([id, group]); return accounts(); },
    calls: () => ({ copies, moves }),
  });
  contextBridge.exposeInMainWorld('mfaUpdates', {
    version: () => '0', channel: () => 'preview', onProgress() {},
  });
} else {
  const { app, BrowserWindow } = require('electron');
  const assert = require('node:assert/strict');
  const path = require('node:path');
  app.setPath('userData', path.join(app.getPath('temp'), 'liubai-mfa-renderer-tests'));
  app.whenReady().then(async () => {
    const win = new BrowserWindow({ show: false, webPreferences: { preload: __filename } });
    const web = win.webContents;
    const run = script => web.executeJavaScript(script);
    await win.loadFile(path.join(__dirname, '../dist/renderer/index.html'));
    const visible = () => run("Array.from(document.querySelectorAll('.account-card'), c => c.dataset.id)");
    const click = selector => run(`document.querySelector('${selector}').click()`);
    const search = text => run(`searchInput.value='${text}'; searchInput.dispatchEvent(new Event('input'))`);
    assert.deepEqual(await visible(), ['2']);
    assert.equal(await run("document.querySelectorAll('.group-toggle[aria-expanded=false]').length"), 3);
    await click('.group-toggle');
    await run('render()');
    assert.deepEqual(await visible(), ['0', '2']);
    await search('服务1');
    assert.deepEqual(await visible(), ['1']);
    await click('.group-toggle');
    await run('render()');
    assert.deepEqual(await visible(), []);
    await search('');
    assert.deepEqual(await visible(), ['0', '2']);

    const point = await run(`(() => {
      const card = document.querySelector('.account-card');
      const r = card.getBoundingClientRect();
      return { x: Math.round(r.left + r.width * .6), y: Math.round(r.top + r.height / 2) };
    })()`);
    web.sendInputEvent({ type: 'mouseMove', ...point });
    web.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...point });
    web.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...point });
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.deepEqual(await run('mfaCore.calls().copies'), ['0']);
    assert.equal(await run(`getComputedStyle(document.elementFromPoint(${point.x}, ${point.y})).cursor`), 'pointer');
    for (const theme of ['light','dark']) {
      await run(`document.documentElement.dataset.theme='${theme}'`);
      assert.equal(await run(`(() => {
        const [active, other] = document.querySelectorAll('.account-card');
        return getComputedStyle(active).borderColor !== getComputedStyle(other).borderColor &&
          getComputedStyle(active).backgroundImage !== getComputedStyle(other).backgroundImage;
      })()`), true);
    }
    for (const target of ['.service-icon', '.issuer', '.account-name', '.code', '.seconds', '.copy-label']) {
      await click(target);
    }
    await click('.drag-grip');
    await click('.more');
    assert.equal(await run("document.querySelector('.account-menu').hidden"), false);
    await click('.more');
    await run(`(() => {
      const dataTransfer = new DataTransfer();
      const send = (selector, type) => document.querySelector(selector).dispatchEvent(
        new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true }));
      send('.account-card','dragstart');
      send('.group-head[data-group="空组"]','dragover');
      send('.group-head[data-group="空组"]','drop');
    })()`);
    assert.deepEqual(await visible(), ['0','2']);
    await run("document.querySelector('.account-card').dataset.expires='0'; AccountsView.tick(); document.querySelector('.account-detail').click()");
    assert.deepEqual(await run('mfaCore.calls()'), { copies: Array(7).fill('0'), moves: [['0', '空组']] });
    await run('locked()');
    assert.deepEqual(await visible(), []);
    await run('authenticate()');
    assert.deepEqual(await visible(), ['2']);
    console.log('启动与解锁折叠、搜索、整行复制、拖动、菜单和过期状态验证通过');
    app.exit(0);
  }).catch(error => { console.error(error); app.exit(1); });
}
