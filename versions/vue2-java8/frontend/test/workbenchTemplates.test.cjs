const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const compiler = require('vue-template-compiler')
const transpile = require('vue-template-es2015-compiler')

test('工作台全部组件的模板可由 Vue 2 构建器处理', () => {
  const directory = path.join(__dirname, '../src')
  for (const filename of fs.readdirSync(directory).filter(name => name.endsWith('.vue'))) {
    const parsed = compiler.parseComponent(fs.readFileSync(path.join(directory, filename), 'utf8'))
    const result = compiler.compile(parsed.template.content)
    assert.deepEqual(result.errors, [], filename)
    assert.doesNotThrow(() => transpile(`var render = function () {${result.render}}`), filename)
  }
})
