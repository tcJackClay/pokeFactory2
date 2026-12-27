// Render the two selection modes with a revealed roll, without a request or a real profile.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const web = createRequire(new URL('../../apps/web/package.json', import.meta.url));
const { renderToStaticMarkup } = web('react-dom/server');
const file = new URL('../../apps/web/src/components/InitialStarterModal.tsx', import.meta.url);
const code = ts.transpileModule(readFileSync(file, 'utf8'), {
  fileName: file.pathname,
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

for (const mode of ['initial_adopt', 'embark_random']) {
  test(`${mode} shows the exact rolled ability alongside BST when present`, () => {
    const starters = ['A', 'B', 'C'].map(speciesId => ({
      speciesId, zhName: '搭档' + speciesId, dexNum: 559, types: ['type'], bst: 348,
      ability: 'Intimidate',
    }));
    // Hydrate the roll, revealed indices, selection and loading flag. Leave other state at its defaults.
    const state = [{ starters }, [0, 1, 2], 1, false];
    const noop = () => null;
    const modules = {
      react: { useEffect: noop, useRef: noop, useState: value => [state.length ? state.shift() : value, noop] },
      'react/jsx-runtime': web('react/jsx-runtime'),
      '@rogue/assets/client': {
        getTypeZh: () => '一般',
        getAbilityZh: ab => (ab === 'Intimidate' ? '威吓' : ab),
      },
      './WfUi': { WfModal: ({ children }) => children },
      './ItemSprite': { ItemSprite: noop },
      './PokemonSprite': { PokemonSprite: noop },
    };
    const exports = {};
    runInNewContext(code, { exports, require: id => modules[id] });
    const html = renderToStaticMarkup(exports.InitialStarterModal({ mode, inline: mode === 'initial_adopt' }));
    const copy = html.replace(/<[^>]+>/g, '');
    assert.match(copy, /一般/);
    assert.match(copy, /搭档B#559威吓 · BST 348/);
    assert.match(copy, mode === 'initial_adopt' ? /领养「搭档B」/ : /选定「搭档B」出发/);
    assert.doesNotMatch(copy, /待揭晓/);
  });
}
