# Comparing equal-sized orders on a test network

Two buyers can owe the same amount. This standalone example assigns a different
Stapleport Collect test address to each synthetic Dispatch order reference.
It does not connect to Dispatch, modify checkout or change a subscription.

Use Node.js 22+ from this directory. The tests are offline.

```sh
npm ci --ignore-scripts
npm test
node preview.cjs 0x1111111111111111111111111111111111111111 93d210ca-35f5-46c0-b528-5511584a9341 0.002854
node preview.cjs 0x1111111111111111111111111111111111111111 93d210ca-35f5-46c0-b528-5511584a9342 0.002854
```

Arguments are a dummy test treasury, a lowercase UUID v4 and a simulated quantity.
Use synthetic values only. Never send funds to these addresses. The preview
reads the public SP testnet RPC (chain 78756), which can see the caller IP,
treasury and hash of the prefixed reference. No private key is needed.

The exported preview function takes the shape of a pending ETH order from
POST /api/billing/crypto/order and a separate test treasury. It ignores the
buyer details and walletAddress. It reuses the digits of amountCrypto as a
test quantity in native USDSP, with no price conversion. It cannot detect
ETH transfers to the existing checkout wallet.

The same treasury and reference always select the same address. At one finalized
block, compare the cumulative receipts (including funds already swept) with the
simulated quantity. Results are empty, short, exact or excess. Change only the
last digit of the UUID to see a different address for the same amount.

An exact total can include unrelated or older transfers. It proves neither
payer identity nor a specific transaction. Never use it to approve an order.
A live integration would need an immutable quote in the chosen asset, a fresh
reference and starting snapshot per order, transaction verification, expiry
and duplicate-credit protection. Keep manual review and access decisions separate.
