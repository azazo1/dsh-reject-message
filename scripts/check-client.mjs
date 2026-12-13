import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import assert from 'node:assert/strict'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pluginId = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name
const code = readFileSync(join(root, 'lib/client.js'), 'utf8')

if (/^\s*import\s/m.test(code)) {
  throw new Error('client bundle still has a top-level ESM import')
}
if (/\bexport\s/.test(code)) {
  throw new Error('client bundle still has an ESM export')
}

if (!code.includes('__ModuleLoader__.load') || !code.includes(`id: "${pluginId}"`)) {
  throw new Error(`client bundle is missing __ModuleLoader__.load id ${pluginId}`)
}

let handoff
const sandbox = {
  window: {
    __ModuleLoader__: {
      load(next) {
        handoff = next
      },
    },
  },
}
sandbox.window.window = sandbox.window
vm.runInNewContext(code, sandbox, { filename: 'client.js' })

if (handoff === undefined) {
  throw new Error('client bundle did not register via __ModuleLoader__.load')
}
if (handoff.id !== pluginId) {
  throw new Error(`registered id ${handoff.id} !== ${pluginId}`)
}

const require = createRequire(import.meta.url)
const exports = handoff.factory((spec) => {
  if (spec === 'react' || spec === 'react/jsx-runtime') return require(spec)
  if (spec === '@deepseek-ai/dsh-client-ui-primitives') {
    return { Button: () => null, Modal: () => null, StateDot: () => null }
  }
  throw new Error(`unexpected require: ${spec}`)
})

if (typeof exports.apply !== 'function') {
  throw new Error('factory did not export apply')
}
if (!Array.isArray(exports.inject) || !['slots', 'remote', 'uiSession.sessionStatus'].every(key => exports.inject.includes(key))) {
  throw new Error(`unexpected inject: ${JSON.stringify(exports.inject)}`)
}

const slots = new Map()
const effects = []
exports.apply({
  logger: { info() {}, warn() {} },
  locale: { register: () => () => {}, resolveText: text => text.en },
  remote: { $mount: async () => () => {} },
  reflect: { get: () => ({}) },
  slots: {
    inject: (_, run) => run(),
    register: (options, render) => slots.set(options.name, { options, render }),
  },
  effect: run => effects.push(run()),
})
const composer = slots.get('conversation.composer')
const approval = { key: 'k', sessionId: 's', toolName: 'bash', kind: 'approval', answer() {} }
assert.equal(composer.options.select({ pendingInteraction: approval }), approval)
const plan = {
  key: 'p', sessionId: 's', kind: 'plan-review', answer() {}, dismiss() {},
  questions: [{ id: 'q', detail: '# Plan', intent: { kind: 'plan-review', approve: 'a' }, options: [{ label: 'a' }, { label: 'b' }] }],
}
assert.equal(composer.options.select({ pendingInteraction: plan }), null)
const status = new Map([['s', { pendingInteraction: plan }]])
const props = {
  sessionId: 's', requestKey: 'p', useSessionStatus: select => select(status),
  review: { id: 'q', approve: { label: 'a' }, decline: { label: 'b' } },
}
const action = slots.get('conversation.plan-review.actions')
assert.equal(action.render(props).props.pending, plan)
status.clear()
assert.equal(action.render(props), null)
for (const dispose of await Promise.all(effects)) dispose?.()
console.log('dsh-reject-message: client loader registration ok')
