const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const compiler = require('vue-template-compiler')

const file = path.join(__dirname, '../src/CostLiteResultsPage.vue')
const source = compiler.parseComponent(fs.readFileSync(file, 'utf8'))
const component = { exports: {} }
new Function('module', source.script.content.replace('export default', 'module.exports ='))(component)

test('费用查询页面的 Vue 2 模板可以编译', () => {
  assert.deepEqual(compiler.compile(source.template.content).errors, [])
})

test('按账期和业务单号查询并打开对应费用明细', async () => {
  let receivedQuery
  const context = {
    formalEnabled: true,
    filters: { billMonth: '2026-11', bizNo: 'B001', sceneId: '' },
    pageNum: 1,
    pageSize: 20,
    loading: {},
    api: {
      async listResults(query) {
        receivedQuery = query
        return { rows: [{ resultId: 9 }], total: 1 }
      },
      async getResult(resultId) {
        return { ledger: { resultId, amountValue: '12.50' } }
      }
    }
  }
  await component.exports.methods.search.call(context)
  assert.deepEqual(receivedQuery, { billMonth: '2026-11', bizNo: 'B001', pageNum: 1, pageSize: 20 })
  assert.equal(context.total, 1)
  await component.exports.methods.openDetail.call(context, context.rows[0])
  assert.equal(context.detailVisible, true)
  assert.equal(context.detail.ledger.amountValue, '12.50')
  assert.equal(context.loading.detail, false)
})
