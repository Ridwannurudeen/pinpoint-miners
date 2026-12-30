# Token supply

Gives the total supply of a token or coin: of an ERC-20 token at a stated block on 17 EVM chains, of a Solana token, and of the native coins Bitcoin, Litecoin, Dogecoin, Solana, XRP, Cardano and BNB. It also gives the balances at the two burn addresses of an EVM token. It says what kind of figure it gives. Circulating supply is not an on-chain figure, and the service says it cannot give it.

`POST https://miners.gudman.xyz/supply` | Miner [7691](https://devnode.telegraphprotocol.com/api/miners/7691) | Intent `TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL` | Telegraph testnet

## Try it

No key and no payment for a direct call. Questions sent to the service are saved privately on the server until 1 January 2027, then deleted.

```sh
curl -s https://miners.gudman.xyz/supply -H 'content-type: application/json' -d '{"token":"USDC","chain":"ethereum","block":26000000}'
```

Main fields of the reply, read on 30 December 2026. With a stated block the figure does not move:

```json
{
  "status": "answered",
  "total_supply": 50276063773.19318,
  "symbol": "USDC",
  "chain": "ethereum",
  "contract": "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  "block": 26000000,
  "block_time": "2026-09-17T21:49:23.000Z",
  "total_supply_raw": "50276063773193178",
  "burned_total": 56315.269876,
  "confirmed_by": 2
}
```

When it cannot answer, it says why and leaves every result empty:

```sh
curl -s https://miners.gudman.xyz/supply -H 'content-type: application/json' -d '{"token":"Narnia Coin","chain":"ethereum"}'
```

```json
{
  "status": "cannot_determine",
  "answer": "\"NARNIA COIN\" was not found on Ethereum in CoinGecko's public token list either. Give the contract address on Ethereum to read a token's total supply.",
  "total_supply": null,
  "contract": null,
  "missing": [
    "the contract address on Ethereum"
  ]
}
```

## How good is it

| Evidence | Result |
|---|---|
| Telegraph's own validation | Approved, 5 of 5, on 29 December |
| Telegraph score, read on 30 December | 0 in epoch 310, rank 8. From 0 to 0 over 6 scored epochs. Scores change every epoch |
| Uptime | [Public check](https://github.com/Ridwannurudeen/pinpoint-uptime), since 30 December 2026 |

Our own blind tests, on a private test copy on our server, not at the public address, with ten or twelve new questions each, written before the service was asked. We wrote the questions and judged every reply against a public source fetched after the reply. These are first tries: the faults they found were fixed afterwards.

| Test | Right | What was wrong |
|---|---|---|
| 28 December | 6 of 10 | SHIB by name, Bitcoin, a claim about USDC that could not be read, USDC on Base |
| 29 December, after fixes | 8 of 10 | Dogecoin (a native coin), and "Wrapped Bitcoin" read as a chain name |
| 29 December, new questions | 6 of 10 | Tokens on Optimism, BNB Smart Chain, Avalanche and Solana were not covered yet |
| 29 December, after the chains were added | 11 of 12 | AERO on Base |

The questions, the replies and our findings are in [test-files/new-services](../../test-files/new-services/README.md).

### Known faults and what was not tested

- Each fault was fixed after its test and checked on the same questions, so only the first try is given. The fourth test is the latest blind test.
- AERO on Base is now answered with "two tokens share this ticker, give the contract address", because CoinGecko lists two tokens with that symbol on Base and neither clearly leads. It does not give a figure for it. That change was checked by us and has unit tests; it was not tested blind.
- Telegraph asked five questions and passed all five.

## Limits

- Ethereum, Polygon PoS, Arbitrum One, Base, OP Mainnet, BNB Smart Chain, Avalanche C-Chain and HyperEVM are read from two providers that must agree. Linea, Scroll, Mantle, Gnosis, Celo, Sonic, Berachain, Unichain and Cronos have one provider (`confirmed_by` is 1), so the figure is not cross-checked.
- A ticker that is not in the built-in list is looked up in CoinGecko's public coin list and confirmed by the contract's own `symbol()`. When two contracts share it and none clearly leads, it asks for the contract address.
- Bitcoin and Litecoin are worked out from block height and the subsidy schedule. Dogecoin is read from an explorer, Solana and XRP from their own nodes, Cardano from Koios epoch totals. BNB and other large native coins come from CoinGecko's market data and are labelled as such; they are not read from the chain. A stated block is honoured for Bitcoin and Litecoin only.
- A token that is read at an old block needs an archive node. If neither of the two providers has it, a fallback node is used, and `confirmed_by` shows how many agreed.
- Free text over 20,000 characters is refused.
- Reading free text costs money, so it stops at $1 of model cost per day, or at 2,000 questions per caller per day. A question that needs a model then gets HTTP 429.

## How it works

Code resolves the token to a contract or mint, calls `totalSupply()` (or reads the mint account on Solana) at one block from two providers, scales it by the decimals, and adds the balances of the zero address and 0x...dEaD. A figure or yes/no claim in the question is judged in code, with Yes or No first. No model is involved when `token` is sent.

- Source: [src/supply.mjs](../../src/supply.mjs). All fields: [CONTRACT.md](../../CONTRACT.md).
- Registered miner file: [miner.yaml](miner.yaml), SHA-256 `5b3448d56d32259089516c9a32eddb5706e76e72930bda28b56c0d0ab2dc7028`.
- Check the hash, activation, a known answer and a refusal, from the top folder: `node check.mjs supply`

## Data sources

- [PublicNode](https://www.publicnode.com/terms). Keyless JSON-RPC. As we read its terms (29 December 2026), automated use for production is allowed.
- [BlockVectra](https://blockvectra.com/en/terms/). Keyless JSON-RPC. As we read its terms, automated use by scripts and agents is allowed.
- [CoinGecko](https://www.coingecko.com/en/api_terms). Public coin list, and market data for some native coins. As we read its API terms, use in a product is allowed, with the attribution "Powered by CoinGecko". The JSON replies carry the name in the answer text, not that line.
- [Dogechain](https://dogechain.com/terms). Dogecoin supply. As we read its terms, use for any lawful purpose is allowed, crawlers and agents included.
- Other sources. Koios (Cardano; no terms page found), the Solana public RPC (its terms page could not be opened), two XRP Ledger servers of the same operator (no terms page), litecoinspace.org and Blockchair (for the Litecoin height; terms not found or not readable), and Sentio, Nodies and drpc as fallback nodes (terms not confirmed). Their terms for this use are not confirmed.
