const test = require('node:test')
const assert = require('node:assert/strict')
const { ZeroAddress, id, parseEther } = require('ethers')
const { preview, abi } = require('./preview.cjs')

const treasury = '0x1111111111111111111111111111111111111111'
const address = '0x44a9924e2e4eAA17c15a183DAf0bbac1748b37c9'
const order = { currency: 'ETH', status: 'pending', reference: '93d210ca-35f5-46c0-b528-5511584a9341', amountCrypto: '0.002854' }
const path = id('dp-' + order.reference)
const due = parseEther(order.amountCrypto)

function fixture(balance, swept = 0n, overrides = {}) {
  return async (method, params) => {
    if (method === 'eth_chainId') return '0x133a4'
    if (method === 'eth_getBlockByNumber') {
      assert.deepEqual(params, ['finalized', false])
      return { number: '0x344' }
    }
    assert.equal(method, 'eth_call')
    assert.equal(params[1], '0x344')
    const { name, args } = abi.parseTransaction(params[0])
    assert.equal(args[0], treasury)
    if (name === 'getwalletadd') {
      assert.equal(args[1], path)
      return abi.encodeFunctionResult(name, [address])
    }
    assert.deepEqual(args[1].toArray(true), [[ZeroAddress, [path]]])
    const received = balance + swept
    const row = { path, token: ZeroAddress, account: address, balance, paid_total: swept, received, ...overrides }
    return abi.encodeFunctionResult(name, [[{ accountinfos: [row], total_received: received }]])
  }
}

for (const [balance, swept, expected] of [
  [0n, 0n, 'empty'], [due - 1n, 0n, 'short'], [due, 0n, 'exact'],
  [0n, due, 'exact'], [1n, due, 'excess']
]) {
  test(expected + ' with swept amount ' + swept, async () => {
    const result = await preview(order, treasury, fixture(balance, swept))
    assert.equal(result.comparison, expected)
    assert.equal(result.address, address)
  })
}

test('reject invalid checkout before RPC', async () => {
  let calls = 0
  for (const fields of [{ currency: 'BTC' }, { status: 'approved' }, { reference: 'bad' },
    { amountCrypto: '0' }, { amountCrypto: '0.0000001' }, { amountCrypto: 0.1 }]) {
    await assert.rejects(preview({ ...order, ...fields }, treasury, () => calls++))
  }
  assert.equal(calls, 0)
})

test('reject wrong network and mismatched data', async () => {
  await assert.rejects(preview(order, treasury, async () => '0x1'), /Wrong network/)
  for (const fields of [{ account: treasury }, { path: id('other') }, { token: address }, { received: 0n }]) {
    await assert.rejects(preview(order, treasury, fixture(due, 0n, fields)), /Inconsistent/)
  }
})
