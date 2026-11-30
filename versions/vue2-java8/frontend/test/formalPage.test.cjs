const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const compiler = require('vue-template-compiler')

const source = compiler.parseComponent(fs.readFileSync(path.join(__dirname, '../src/CostLiteFormalPage.vue'), 'utf8'))
const component = { exports: {} }
new Function('module', source.script.content.replace('export default', 'module.exports ='))(component)

test('正式核算页面的 Vue 2 模板可以编译', () => {
  assert.deepEqual(compiler.compile(source.template.content).errors, [])
})

test('正式核算请求保留业务记录与已生效版本', () => {
  const context = {
    selectedScene: { sceneId: 7 },
    form: { versionId: 9, billMonth: '2026-11', inputJson: '{"workRecord":{"hours":8}}', remark: '' },
    taskType: 'FORMAL_SINGLE'
  }
  const result = component.exports.methods.taskPayload.call(context)
  assert.equal(result.sceneId, 7)
  assert.equal(result.versionId, 9)
  assert.equal(JSON.parse(result.inputJson).workRecord.hours, 8)
})
