const { Interface, ZeroAddress, getAddress, id, parseEther, formatEther } = require('ethers')

const hub = '0xC8E7104416d30Bd58782D373EC59B4D4066fc8f1'
const abi = new Interface([
  'function getwalletadd(address,bytes32) view returns (address)',
  'function gettokensreceiveds(address,(address,bytes32[])[]) view returns (((bytes32 path,address token,address account,uint256 balance,uint256 paid_total,uint256 received)[] accountinfos,uint256 total_received)[])'
])

async function rpc(method, params = []) {
  const response = await fetch('https://rpc-test.stapleport.com', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  })
  if (!response.ok) throw Error('RPC HTTP ' + response.status)
  const data = await response.json()
  if (data.id !== 1 || data.error || data.result == null) throw Error('RPC failed for ' + method)
  return data.result
}

async function preview({ reference, amountCrypto, currency, status }, destination, request = rpc) {
  if (currency !== 'ETH' || status !== 'pending') throw Error('Expected pending ETH checkout')
  if (typeof reference !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(reference)) {
    throw Error('Expected lowercase UUID v4')
  }
  if (typeof amountCrypto !== 'string' || !/^(0|[1-9]\d{0,17})(\.\d{1,6})?$/.test(amountCrypto)) throw Error('Invalid amount')
  const expected = parseEther(amountCrypto)
  if (!expected) throw Error('Zero amount')
  const treasury = getAddress(destination)
  if ([ZeroAddress, getAddress(hub)].includes(treasury)) throw Error('Invalid treasury')
  if (await request('eth_chainId') !== '0x133a4') throw Error('Wrong network')
  const { number: block } = await request('eth_getBlockByNumber', ['finalized', false])
  if (!/^0x[0-9a-f]+$/i.test(block)) throw Error('Invalid block')
  const path = id('dp-' + reference)
  async function read(name, args) {
    const data = abi.encodeFunctionData(name, args)
    const result = await request('eth_call', [{ to: hub, data }, block])
    return abi.decodeFunctionResult(name, result)[0]
  }
  const address = await read('getwalletadd', [treasury, path])
  const groups = await read('gettokensreceiveds', [treasury, [[ZeroAddress, [path]]]])
  const row = groups[0]?.accountinfos[0]
  if (groups.length !== 1 || groups[0].accountinfos.length !== 1 ||
      [ZeroAddress, treasury, getAddress(hub)].includes(address) ||
      row.account !== address || row.path !== path || row.token !== ZeroAddress ||
      row.received !== row.balance + row.paid_total || row.received !== groups[0].total_received) {
    throw Error('Inconsistent receipt')
  }
  const received = row.received
  const comparison = received === 0n ? 'empty' : received < expected ? 'short' :
    received === expected ? 'exact' : 'excess'
  return { network: 'sp-testnet', asset: 'USDSP', block, reference, address,
    simulatedDue: formatEther(expected), cumulative: formatEther(received), comparison }
}

module.exports = { preview, abi }

if (require.main === module) {
  const [destination, reference, amountCrypto] = process.argv.slice(2)
  preview({ currency: 'ETH', status: 'pending', reference, amountCrypto }, destination)
    .then(result => console.log(JSON.stringify(result, null, 2)))
    .catch(error => {
      console.error(error.message)
      process.exitCode = 1
    })
}
