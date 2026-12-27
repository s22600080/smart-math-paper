import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('종이 캔버스를 버리면 관찰자, 이벤트, 비트맵을 해제한다', () => {
  let disconnected = 0;
  const context = vm.createContext({ ResizeObserver: class {
    observe() {}
    disconnect() { disconnected += 1; }
  } });
  vm.runInContext(source('../app/view.js'), context);
  const canvas = { getContext: () => ({}), width: 1000, height: 800 };
  const view = new context.PaperView(canvas);
  assert.equal(typeof canvas.onpointerdown, 'function');
  view.dispose();
  view.dispose();
  view.draw(); // A queued resize callback after disposal must be harmless.
  assert.equal(disconnected, 1);
  assert.equal(canvas.width, 0);
  assert.equal(canvas.height, 0);
  for (const event of ['onpointerdown', 'onpointermove', 'onpointerup', 'onpointercancel', 'onkeydown']) {
    assert.equal(canvas[event], null);
  }
});

test('테마·글자 변경은 WebView를 재생성하지 않고 화면을 갱신한다', () => {
  const manifest = source('../phone/android/AndroidManifest.xml');
  assert.match(manifest, /configChanges="[^"]*fontScale[^"]*uiMode[^"]*colorMode/);
  const host = source('../phone/android/src/kr/paper/math/MainActivity.java');
  const config = host.split('public void onConfigurationChanged(Configuration c) {')[1].split('\n    }')[0];
  assert.match(config, /textSize\(c\)/);
  assert.match(config, /tell\("focus"\)/);
  assert.doesNotMatch(config, /destroy|loadUrl|start\(/);
  assert.match(host, /Renderer gone; crashed=/);
});

test('Android PR 검증은 실행하되 배포 가지를 덮어쓰지 않는다', () => {
  const workflow = source('../../.github/workflows/phone.yml');
  assert.match(workflow, /pull_request:/);
  assert.match(workflow, /api: \[34, 36\]/);
  assert.match(workflow, /github.event_name != 'pull_request'/);
});
