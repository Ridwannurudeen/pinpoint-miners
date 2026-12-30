import { getJson, invalid, unknown, answered, judge, SourceError } from './lib.mjs'
import { S, CLAIM, CLAIM_GUIDE, inText, numberInText, blockNumber } from './reader.mjs'
import { chainOf } from './onchain.mjs'

// An ERC-20 token's totalSupply() and the balances at the two usual burn addresses, read by eth_call at one block on
// public JSON-RPC nodes of Ethereum, Polygon PoS or Arbitrum One. A symbol is resolved only through the fixed list of
// contracts below, each checked on-chain (symbol, decimals and name) on 2026-12-28 and confirmed on two providers.
// Circulating supply is not an on-chain figure and is never guessed.
const CONTRACTS = {
  "ethereum": {
    "USDT": {
      "address": "0xdAC17F958D2ee523a2206206994597C13D831ec7",
      "decimals": 6,
      "symbol": "USDT",
      "name": "Tether USD"
    },
    "USDC": {
      "address": "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      "decimals": 6,
      "symbol": "USDC",
      "name": "USD Coin"
    },
    "DAI": {
      "address": "0x6B175474E89094C44Da98b954EedeAC495271d0F",
      "decimals": 18,
      "symbol": "DAI",
      "name": "Dai Stablecoin"
    },
    "WETH": {
      "address": "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2",
      "decimals": 18,
      "symbol": "WETH",
      "name": "Wrapped Ether"
    },
    "WBTC": {
      "address": "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599",
      "decimals": 8,
      "symbol": "WBTC",
      "name": "Wrapped BTC"
    },
    "LINK": {
      "address": "0x514910771AF9Ca656af840dff83E8264EcF986CA",
      "decimals": 18,
      "symbol": "LINK",
      "name": "ChainLink Token"
    },
    "UNI": {
      "address": "0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984",
      "decimals": 18,
      "symbol": "UNI",
      "name": "Uniswap"
    },
    "AAVE": {
      "address": "0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9",
      "decimals": 18,
      "symbol": "AAVE",
      "name": "Aave Token"
    },
    "SHIB": {
      "address": "0x95aD61b0a150d79219dCF64E1E6Cc01f0B64C4cE",
      "decimals": 18,
      "symbol": "SHIB",
      "name": "SHIBA INU"
    },
    "PEPE": {
      "address": "0x6982508145454Ce325dDbE47a25d4ec3d2311933",
      "decimals": 18,
      "symbol": "PEPE",
      "name": "Pepe"
    },
    "LDO": {
      "address": "0x5A98FcBEA516Cf06857215779Fd812CA3beF1B32",
      "decimals": 18,
      "symbol": "LDO",
      "name": "Lido DAO Token"
    },
    "CRV": {
      "address": "0xD533a949740bb3306d119CC777fa900bA034cd52",
      "decimals": 18,
      "symbol": "CRV",
      "name": "Curve DAO Token"
    },
    "MKR": {
      "address": "0x9f8F72aA9304c8B593d555F12eF6589cC3A579A2",
      "decimals": 18,
      "symbol": "MKR",
      "name": "Maker"
    },
    "SNX": {
      "address": "0xC011a73ee8576Fb46F5E1c5751cA3B9Fe0af2a6F",
      "decimals": 18,
      "symbol": "SNX",
      "name": "Synthetix Network Token"
    },
    "COMP": {
      "address": "0xc00e94Cb662C3520282E6f5717214004A7f26888",
      "decimals": 18,
      "symbol": "COMP",
      "name": "Compound"
    },
    "APE": {
      "address": "0x4d224452801ACEd8B2F0aebE155379bb5D594381",
      "decimals": 18,
      "symbol": "APE",
      "name": "ApeCoin"
    },
    "POL": {
      "address": "0x455e53CBB86018Ac2B8092FdCd39d8444aFFC3F6",
      "decimals": 18,
      "symbol": "POL",
      "name": "Polygon Ecosystem Token"
    },
    "MATIC": {
      "address": "0x7D1AfA7B718fb893dB30A3aBc0Cfc608AaCfeBB0",
      "decimals": 18,
      "symbol": "MATIC",
      "name": "Matic Token"
    },
    "STETH": {
      "address": "0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84",
      "decimals": 18,
      "symbol": "stETH",
      "name": "Liquid staked Ether 2.0"
    },
    "WSTETH": {
      "address": "0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0",
      "decimals": 18,
      "symbol": "wstETH",
      "name": "Wrapped liquid staked Ether 2.0"
    },
    "RETH": {
      "address": "0xae78736Cd615f374D3085123A210448E74Fc6393",
      "decimals": 18,
      "symbol": "rETH",
      "name": "Rocket Pool ETH"
    },
    "CBETH": {
      "address": "0xBe9895146f7AF43049ca1c1AE358B0541Ea49704",
      "decimals": 18,
      "symbol": "cbETH",
      "name": "Coinbase Wrapped Staked ETH"
    },
    "USDE": {
      "address": "0x4c9EDD5852cd905f086C759E8383e09bff1E68B3",
      "decimals": 18,
      "symbol": "USDe",
      "name": "USDe"
    },
    "SUSDE": {
      "address": "0x9D39A5DE30e57443BfF2A8307A4256c8797A3497",
      "decimals": 18,
      "symbol": "sUSDe",
      "name": "Staked USDe"
    },
    "USDS": {
      "address": "0xdC035D45d973E3EC169d2276DDab16f1e407384F",
      "decimals": 18,
      "symbol": "USDS",
      "name": "USDS Stablecoin"
    },
    "SKY": {
      "address": "0x56072C95FAA701256059aa122697B133aDEd9279",
      "decimals": 18,
      "symbol": "SKY",
      "name": "SKY Governance Token"
    },
    "ENA": {
      "address": "0x57e114B691Db790C35207b2e685D4A43181e6061",
      "decimals": 18,
      "symbol": "ENA",
      "name": "ENA"
    },
    "ONDO": {
      "address": "0xfAbA6f8e4a5E8Ab82F62fe7C39859FA577269BE3",
      "decimals": 18,
      "symbol": "ONDO",
      "name": "Ondo"
    },
    "GUSD": {
      "address": "0x056Fd409E1d7A124BD7017459dFEa2F387b6d5Cd",
      "decimals": 2,
      "symbol": "GUSD",
      "name": "Gemini dollar"
    },
    "USDP": {
      "address": "0x8E870D67F660D95d5be530380D0eC0bd388289E1",
      "decimals": 18,
      "symbol": "USDP",
      "name": "Pax Dollar"
    },
    "PYUSD": {
      "address": "0x6c3ea9036406852006290770BEdFcAbA0e23A0e8",
      "decimals": 6,
      "symbol": "PYUSD",
      "name": "PayPal USD"
    },
    "FDUSD": {
      "address": "0xc5f0f7b66764F6ec8C8Dff7BA683102295E16409",
      "decimals": 18,
      "symbol": "FDUSD",
      "name": "First Digital USD"
    },
    "TUSD": {
      "address": "0x0000000000085d4780B73119b644AE5ecd22b376",
      "decimals": 18,
      "symbol": "TUSD",
      "name": "TrueUSD"
    },
    "BUSD": {
      "address": "0x4Fabb145d64652a948d72533023f6E7A623C7C53",
      "decimals": 18,
      "symbol": "BUSD",
      "name": "BUSD"
    },
    "CRO": {
      "address": "0xA0b73E1Ff0B80914AB6fe0444E65848C4C34450b",
      "decimals": 8,
      "symbol": "CRO",
      "name": "CRO"
    },
    "FLOKI": {
      "address": "0xcf0C122c6b73ff809C693DB761e7BaeBe62b6a2E",
      "decimals": 9,
      "symbol": "FLOKI",
      "name": "FLOKI"
    },
    "PENDLE": {
      "address": "0x808507121B80c02388fAd14726482e061B8da827",
      "decimals": 18,
      "symbol": "PENDLE",
      "name": "Pendle"
    },
    "ENS": {
      "address": "0xC18360217D8F7Ab5e7c516566761Ea12Ce7F9D72",
      "decimals": 18,
      "symbol": "ENS",
      "name": "Ethereum Name Service"
    },
    "GRT": {
      "address": "0xc944E90C64B2c07662A292be6244BDf05Cda44a7",
      "decimals": 18,
      "symbol": "GRT",
      "name": "Graph Token"
    },
    "MANA": {
      "address": "0x0F5D2fB29fb7d3CFeE444a200298f468908cC942",
      "decimals": 18,
      "symbol": "MANA",
      "name": "Decentraland MANA"
    },
    "1INCH": {
      "address": "0x111111111117dC0aa78b770fA6A738034120C302",
      "decimals": 18,
      "symbol": "1INCH",
      "name": "1INCH Token"
    },
    "CVX": {
      "address": "0x4e3FBD56CD56c3e72c1403e103b45Db9da5B9D2B",
      "decimals": 18,
      "symbol": "CVX",
      "name": "Convex Token"
    },
    "DYDX": {
      "address": "0x92D6C1e31e14520e676a687F0a93788B716BEff5",
      "decimals": 18,
      "symbol": "DYDX",
      "name": "dYdX"
    },
    "BLUR": {
      "address": "0x5283D291DBCF85356A21bA090E6db59121208b44",
      "decimals": 18,
      "symbol": "BLUR",
      "name": "Blur"
    },
    "MORPHO": {
      "address": "0x58D97B57BB95320F9a05dC918Aef65434969c2B2",
      "decimals": 18,
      "symbol": "MORPHO",
      "name": "Morpho Token"
    },
    "EIGEN": {
      "address": "0xec53bF9167f50cDEB3Ae105f56099aaaB9061F83",
      "decimals": 18,
      "symbol": "EIGEN",
      "name": "Eigen"
    },
    "FET": {
      "address": "0xaea46A60368A7bD060eec7DF8CBa43b7EF41Ad85",
      "decimals": 18,
      "symbol": "FET",
      "name": "Fetch"
    }
  },
  "polygon": {
    "USDC": {
      "address": "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
      "decimals": 6,
      "symbol": "USDC",
      "name": "USD Coin"
    },
    "DAI": {
      "address": "0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063",
      "decimals": 18,
      "symbol": "DAI",
      "name": "(PoS) Dai Stablecoin"
    },
    "WETH": {
      "address": "0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619",
      "decimals": 18,
      "symbol": "WETH",
      "name": "Wrapped Ether"
    },
    "WBTC": {
      "address": "0x1bfd67037b42cf73acF2047067bd4F2C47D9BfD6",
      "decimals": 8,
      "symbol": "WBTC",
      "name": "(PoS) Wrapped BTC"
    },
    "LINK": {
      "address": "0x53E0bca35eC356BD5ddDFebbD1Fc0fD03FaBad39",
      "decimals": 18,
      "symbol": "LINK",
      "name": "ChainLink Token"
    },
    "AAVE": {
      "address": "0xD6DF932A45C0f255f85145f286eA0b292B21C90B",
      "decimals": 18,
      "symbol": "AAVE",
      "name": "Aave (PoS)"
    },
    "USDT0": {
      "address": "0xc2132D05D31c914a87C6611C10748AEb04B58e8F",
      "decimals": 6,
      "symbol": "USDT0",
      "name": "USDT0"
    }
  },
  "arbitrum": {
    "USDC": {
      "address": "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
      "decimals": 6,
      "symbol": "USDC",
      "name": "USD Coin"
    },
    "DAI": {
      "address": "0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1",
      "decimals": 18,
      "symbol": "DAI",
      "name": "Dai Stablecoin"
    },
    "WBTC": {
      "address": "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f",
      "decimals": 8,
      "symbol": "WBTC",
      "name": "Wrapped BTC"
    },
    "LINK": {
      "address": "0xf97f4df75117a78c1A5a0DBb814Af92458539FB4",
      "decimals": 18,
      "symbol": "LINK",
      "name": "ChainLink Token"
    },
    "ARB": {
      "address": "0x912CE59144191C1204E64559FE8253a0e49E6548",
      "decimals": 18,
      "symbol": "ARB",
      "name": "Arbitrum"
    },
    "GMX": {
      "address": "0xfc5A1A6EB076a2C7aD06eD22C90d7E710E35ad0a",
      "decimals": 18,
      "symbol": "GMX",
      "name": "GMX"
    },
    "MAGIC": {
      "address": "0x539bdE0d7Dbd336b79148AA742883198BBF60342",
      "decimals": 18,
      "symbol": "MAGIC",
      "name": "MAGIC"
    },
    "UNI": {
      "address": "0xFa7F8980b0f1E64A2062791cc3b0871572f1F7f0",
      "decimals": 18,
      "symbol": "UNI",
      "name": "Uniswap"
    },
    "WETH": {
      "address": "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1",
      "decimals": 18,
      "symbol": "WETH",
      "name": "Wrapped Ether"
    }
  },
  "base": {
    "USDC": {
      "address": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      "decimals": 6,
      "symbol": "USDC",
      "name": "USD Coin"
    },
    "EURC": {
      "address": "0x60a3E35Cc302bFA44Cb288Bc5a4F316Fdb1adb42",
      "decimals": 6,
      "symbol": "EURC",
      "name": "EURC"
    },
    "WETH": {
      "address": "0x4200000000000000000000000000000000000006",
      "decimals": 18,
      "symbol": "WETH",
      "name": "Wrapped Ether"
    },
    "CBBTC": {
      "address": "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf",
      "decimals": 8,
      "symbol": "cbBTC",
      "name": "Coinbase Wrapped BTC"
    },
    "DAI": {
      "address": "0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb",
      "decimals": 18,
      "symbol": "DAI",
      "name": "Dai Stablecoin"
    },
    "USDT": {
      "address": "0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2",
      "decimals": 6,
      "symbol": "USDT",
      "name": "Tether USD"
    }
  },
  "optimism": {
    "OP": { "address": "0x4200000000000000000000000000000000000042", "decimals": 18, "symbol": "OP", "name": "Optimism" },
    "USDC": { "address": "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", "decimals": 6, "symbol": "USDC", "name": "USD Coin" },
    "USDT": { "address": "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", "decimals": 6, "symbol": "USDT", "name": "Tether USD" },
    "USDT0": { "address": "0x01bff41798a0bcf287b996046ca68b395dbc1071", "decimals": 6, "symbol": "USDT0", "name": "USD₮0" },
    "WETH": { "address": "0x4200000000000000000000000000000000000006", "decimals": 18, "symbol": "WETH", "name": "Wrapped Ether" },
    "WBTC": { "address": "0x68f180fcCe6836688e9084f035309E29Bf0A2095", "decimals": 8, "symbol": "WBTC", "name": "Wrapped BTC" },
    "DAI": { "address": "0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1", "decimals": 18, "symbol": "DAI", "name": "Dai Stablecoin" },
    "LINK": { "address": "0x350a791Bfc2C21F9Ed5d10980Dad2e2638ffa7f6", "decimals": 18, "symbol": "LINK", "name": "ChainLink Token" },
    "UNI": { "address": "0x6fd9d7AD17242c41f7131d257212c54A0e816691", "decimals": 18, "symbol": "UNI", "name": "Uniswap" },
    "WSTETH": { "address": "0x1F32b1c2345538c0c6f582fCB022739c4A194Ebb", "decimals": 18, "symbol": "wstETH", "name": "Wrapped liquid staked Ether 2.0" },
    "USDE": { "address": "0x5d3a1Ff2b6BAb83b63cd9AD0787074081a52ef34", "decimals": 18, "symbol": "USDe", "name": "USDe" },
    "LDO": { "address": "0xFdb794692724153d1488CcdBE0C56c252596735F", "decimals": 18, "symbol": "LDO", "name": "Lido DAO Token" },
    "CRV": { "address": "0x0994206dfE8De6Ec6920FF4D779B0d950605Fb53", "decimals": 18, "symbol": "CRV", "name": "Curve DAO Token" },
    "VELO": { "address": "0x9560e827aF36c94D2Ac33a39bCE1Fe78631088Db", "decimals": 18, "symbol": "VELO", "name": "VelodromeV2" }
  },
  "bnb": {
    "WBNB": { "address": "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c", "decimals": 18, "symbol": "WBNB", "name": "Wrapped BNB" },
    "USDT": { "address": "0x55d398326f99059fF775485246999027B3197955", "decimals": 18, "symbol": "USDT", "name": "Tether USD" },
    "USDC": { "address": "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", "decimals": 18, "symbol": "USDC", "name": "USD Coin" },
    "BUSD": { "address": "0xe9e7CEA3DedcA5984780Bafc599bD69ADd087D56", "decimals": 18, "symbol": "BUSD", "name": "BUSD Token" },
    "CAKE": { "address": "0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82", "decimals": 18, "symbol": "Cake", "name": "PancakeSwap Token" },
    "BTCB": { "address": "0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c", "decimals": 18, "symbol": "BTCB", "name": "BTCB Token" },
    "LINK": { "address": "0xF8A0BF9cF54Bb92F17374d9e9A321E6a111a51bD", "decimals": 18, "symbol": "LINK", "name": "ChainLink Token" },
    "AAVE": { "address": "0xfb6115445Bff7b52FeB98650C87f44907E58f802", "decimals": 18, "symbol": "AAVE", "name": "Aave Token" },
    "UNI": { "address": "0xBf5140A22578168FD562DCcF235E5D43A02ce9B1", "decimals": 18, "symbol": "UNI", "name": "Uniswap" },
    "FLOKI": { "address": "0xfb5B838b6cfEEdC2873aB27866079AC55363D37E", "decimals": 9, "symbol": "FLOKI", "name": "FLOKI" },
    "TUSD": { "address": "0x14016E85a25aeb13065688cAFB43044C2ef86784", "decimals": 18, "symbol": "TUSD", "name": "TrueUSD" },
    "TWT": { "address": "0x4B0F1812e5Df2A09796481Ff14017e6005508003", "decimals": 18, "symbol": "TWT", "name": "Trust Wallet" }
  },
  "avalanche": {
    "WAVAX": { "address": "0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7", "decimals": 18, "symbol": "WAVAX", "name": "Wrapped AVAX" },
    "JOE": { "address": "0x6e84a6216eA6dACC71eE8E6b0a5B7322EEbC0fDd", "decimals": 18, "symbol": "JOE", "name": "JoeToken" },
    "USDC": { "address": "0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E", "decimals": 6, "symbol": "USDC", "name": "USD Coin" },
    "USDC.E": { "address": "0xA7D7079b0FEaD91F3e65f86E8915Cb59c1a4C664", "decimals": 6, "symbol": "USDC.e", "name": "USD Coin" },
    "USDT.E": { "address": "0xc7198437980c041c805A1EDcbA50c1Ce5db95118", "decimals": 6, "symbol": "USDT.e", "name": "Tether USD" },
    "DAI.E": { "address": "0xd586E7F844cEa2F87f50152665BCbc2C279D8d70", "decimals": 18, "symbol": "DAI.e", "name": "Dai Stablecoin" },
    "WBTC.E": { "address": "0x50b7545627a5162F82A992c33b87aDc75187B218", "decimals": 8, "symbol": "WBTC.e", "name": "Wrapped BTC" },
    "WETH.E": { "address": "0x49D5c2BdFfac6CE2BFdB6640F4F80f226bc10bAB", "decimals": 18, "symbol": "WETH.e", "name": "Wrapped Ether" },
    "AAVE.E": { "address": "0x63a72806098Bd3D9520cC43356dD78afe5D386D9", "decimals": 18, "symbol": "AAVE.e", "name": "Aave Token" },
    "QI": { "address": "0x8729438EB15e2C8B576fCc6AeCdA6A148776C0F5", "decimals": 18, "symbol": "QI", "name": "BENQI" },
    "PNG": { "address": "0x60781C2586D68229fde47564546784ab3fACA982", "decimals": 18, "symbol": "PNG", "name": "Pangolin" },
    "SAVAX": { "address": "0x2b2C81e08f1Af8835a78Bb2A90AE924ACE0eA4bE", "decimals": 18, "symbol": "sAVAX", "name": "Staked AVAX" },
    "BTC.B": { "address": "0x152b9d0FdC40C096757F570A51E494bd4b943E50", "decimals": 8, "symbol": "BTC.b", "name": "Bitcoin" },
    "COQ": { "address": "0x420FcA0121DC28039145009570975747295f2329", "decimals": 18, "symbol": "COQ", "name": "COQINU" }
  },
  "hyperevm": {
    "WHYPE": { "address": "0x5555555555555555555555555555555555555555", "decimals": 18, "symbol": "WHYPE", "name": "Wrapped HYPE" },
    "USDC": { "address": "0xb88339CB7199b77E23DB6E890353E22632Ba630f", "decimals": 6, "symbol": "USDC", "name": "USDC" }
  },
  "linea": {
    "USDC": { "address": "0x176211869cA2b568f2A7D4EE941E073a821EE1ff", "decimals": 6, "symbol": "USDC", "name": "USDC" },
    "USDT": { "address": "0xA219439258ca9da29E9Cc4cE5596924745e12B93", "decimals": 6, "symbol": "USDT", "name": "Tether USD" },
    "BUSD": { "address": "0x7d43AABC515C356145049227CeE54B608342c0ad", "decimals": 18, "symbol": "BUSD", "name": "Binance USD" }
  },
  "scroll": {
    "WETH": { "address": "0x5300000000000000000000000000000000000004", "decimals": 18, "symbol": "WETH", "name": "Wrapped Ether" },
    "USDC": { "address": "0x06eFdBFf2a14a7c8E15944D1F4A48F9F95F663A4", "decimals": 6, "symbol": "USDC", "name": "USD Coin" },
    "USDT": { "address": "0xf55BEC9cafDbE8730f096Aa55dad6D22d44099Df", "decimals": 6, "symbol": "USDT", "name": "Tether USD" }
  },
  "mantle": {
    "WETH": { "address": "0xdEAddEaDdeadDEadDEADDEAddEADDEAddead1111", "decimals": 18, "symbol": "WETH", "name": "Ether" },
    "USDC": { "address": "0x09Bc4E0D864854c6aFB6eB9A9cdF58aC190D0dF9", "decimals": 6, "symbol": "USDC", "name": "USD Coin" },
    "USDT": { "address": "0x201EBa5CC46D216Ce6DC03F6a759e8E766e956aE", "decimals": 6, "symbol": "USDT", "name": "Tether USD" },
    "METH": { "address": "0xcDA86A272531e8640cD7F1a92c01839911B90bb0", "decimals": 18, "symbol": "mETH", "name": "mETH" }
  },
  "gnosis": {
    "WETH": { "address": "0x6A023CCd1ff6F2045C3309768eAd9E68F978f6e1", "decimals": 18, "symbol": "WETH", "name": "Wrapped Ether on xDai" },
    "USDC": { "address": "0xDDAfbb505ad214D7b80b1f830fcCc89B60fb7A83", "decimals": 6, "symbol": "USDC", "name": "USD//C on xDai" },
    "USDT": { "address": "0x4ECaBa5870353805a9F068101A40E0f32ed605C6", "decimals": 6, "symbol": "USDT", "name": "Tether USD on xDai" },
    "GNO": { "address": "0x9C58BAcC331c9aa871AFD802DB6379a98e80CEdb", "decimals": 18, "symbol": "GNO", "name": "Gnosis Token on xDai" },
    "SDAI": { "address": "0xaf204776c7245bF4147c2612BF6e5972Ee483701", "decimals": 18, "symbol": "sDAI", "name": "Savings xDAI" },
    "EURE": { "address": "0xCb444e90D8198415266c6a2724b7900fb12FC56E", "decimals": 18, "symbol": "EURe", "name": "Monerium EUR emoney" }
  },
  "celo": {
    "CELO": { "address": "0x471EcE3750Da237f93B8E339c536989b8978a438", "decimals": 18, "symbol": "CELO", "name": "Celo native asset" },
    "CUSD": { "address": "0x765DE816845861e75A25fCA122bb6898B8B1282a", "decimals": 18, "symbol": "USDm", "name": "Mento Dollar" },
    "USDM": { "address": "0x765DE816845861e75A25fCA122bb6898B8B1282a", "decimals": 18, "symbol": "USDm", "name": "Mento Dollar" },
    "USDC": { "address": "0xcebA9300f2b948710d2653dD7B07f33A8B32118C", "decimals": 6, "symbol": "USDC", "name": "USDC" },
    "USDT": { "address": "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e", "decimals": 6, "symbol": "USDT", "name": "Tether USD" },
    "WETH": { "address": "0x4200000000000000000000000000000000000006", "decimals": 18, "symbol": "WETH", "name": "Wrapped Ether" }
  },
  "sonic": {
    "WS": { "address": "0x039e2fB66102314Ce7b64Ce5Ce3E5183bc94aD38", "decimals": 18, "symbol": "wS", "name": "Wrapped Sonic" }
  },
  "berachain": {
    "WBERA": { "address": "0x6969696969696969696969696969696969696969", "decimals": 18, "symbol": "WBERA", "name": "Wrapped Bera" }
  },
  "unichain": {
    "USDC": { "address": "0x078D782b760474a361dDA0AF3839290b0EF57AD6", "decimals": 6, "symbol": "USDC", "name": "USDC" },
    "WETH": { "address": "0x4200000000000000000000000000000000000006", "decimals": 18, "symbol": "WETH", "name": "Wrapped Ether" }
  },
  "cronos": {
    "WCRO": { "address": "0x5C7F8A570d578ED84E63fdFA7b1eE72dEae1AE23", "decimals": 18, "symbol": "WCRO", "name": "Wrapped CRO" },
    "USDC": { "address": "0xc21223249CA28397B4B6541dfFaEcC539BfF0c59", "decimals": 6, "symbol": "USDC", "name": "USD Coin" },
    "USDT": { "address": "0x66e428c3f67a68878562e79A0234c1F83c208770", "decimals": 6, "symbol": "USDT", "name": "Tether USD" },
    "DAI": { "address": "0xF2001B145b43032AAF5Ee2884e456CCd805F677D", "decimals": 18, "symbol": "DAI", "name": "Dai Stablecoin" },
    "VVS": { "address": "0x2D03bECE6747ADC00E1a131BBA1469C15fD11e03", "decimals": 18, "symbol": "VVS", "name": "VVSToken" }
  }
}

// SPL tokens on Solana: mint address, decimals and the name and ticker each issuer uses. Supply is read from the mint
// account itself (getAccountInfo, jsonParsed) on PublicNode and BlockVectra, whose terms allow automated use.
export const SPL = {
  JUP: { mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', decimals: 6, symbol: 'JUP', name: 'Jupiter' },
  USDC: { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', decimals: 6, symbol: 'USDC', name: 'USD Coin' },
  USDT: { mint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', decimals: 6, symbol: 'USDT', name: 'Tether USD' },
  WSOL: { mint: 'So11111111111111111111111111111111111111112', decimals: 9, symbol: 'WSOL', name: 'Wrapped SOL' },
  BONK: { mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', decimals: 5, symbol: 'BONK', name: 'Bonk' },
  RAY: { mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R', decimals: 6, symbol: 'RAY', name: 'Raydium' },
  ORCA: { mint: 'orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE', decimals: 6, symbol: 'ORCA', name: 'Orca' },
  PYTH: { mint: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3', decimals: 6, symbol: 'PYTH', name: 'Pyth Network' },
  JTO: { mint: 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL', decimals: 9, symbol: 'JTO', name: 'Jito' },
  WIF: { mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', decimals: 6, symbol: 'WIF', name: 'dogwifhat' },
  W: { mint: '85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ', decimals: 6, symbol: 'W', name: 'Wormhole' },
  FARTCOIN: { mint: '9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump', decimals: 6, symbol: 'FARTCOIN', name: 'Fartcoin' },
  TRUMP: { mint: '6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN', decimals: 6, symbol: 'TRUMP', name: 'TRUMP' },
  POPCAT: { mint: '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr', decimals: 9, symbol: 'POPCAT', name: 'Popcat' }
}
const SPL_BY_MINT = new Map(Object.values(SPL).map(e => [e.mint, e]))

// Ethereum, Polygon PoS, Arbitrum One, Base, OP Mainnet, BNB Smart Chain, Avalanche C-Chain and HyperEVM each have
// two keyless providers whose terms allow automated access to their endpoints for production use in other
// applications: PublicNode (publicnode.com/terms, Automated Access) and BlockVectra (blockvectra.com/en/terms,
// section 14 AI agents and automated access and section 22 use of data). They serve the latest block. For a stated
// older block both refuse archive state (PublicNode asks for a personal token; BlockVectra keeps only recent state),
// so the "archive" providers below are tried only then; their terms are not confirmed on automated use (Sentio's terms
// page is a privacy notice; Nodies/NodeReal/dRPC terms are generic) and are listed in SWAP-REPORT.md.
// Linea, Scroll, Mantle, Gnosis, Celo, Sonic, Berachain, Unichain and Cronos are served keyless by PublicNode only:
// no second allowed keyless provider was found for them, so their figures are not cross-checked and the reply's
// confirmed_by is 1. They are the widely used EVM chains PublicNode serves at the latest block.
export const CHAINS = {
  ethereum: { label: 'Ethereum', rpcs: ['https://ethereum-rpc.publicnode.com', 'https://api.blockvectra.com/v1/eth_mainnet/public'], archive: ['https://mainnet.rpc.sentio.xyz', 'https://ethereum-public.nodies.app'] },
  polygon: { label: 'Polygon PoS', rpcs: ['https://polygon-bor-rpc.publicnode.com', 'https://api.blockvectra.com/v1/polygon_mainnet/public'], archive: ['https://matic.rpc.sentio.xyz', 'https://polygon.drpc.org'] },
  arbitrum: { label: 'Arbitrum One', rpcs: ['https://arbitrum-one-rpc.publicnode.com', 'https://api.blockvectra.com/v1/arb_mainnet/public'], archive: ['https://arbitrum-one.rpc.sentio.xyz', 'https://arbitrum-one-public.nodies.app'] },
  base: { label: 'Base', rpcs: ['https://base-rpc.publicnode.com', 'https://api.blockvectra.com/v1/base_mainnet/public'], archive: ['https://base.rpc.sentio.xyz', 'https://base-public.nodies.app'] },
  optimism: { label: 'OP Mainnet', rpcs: ['https://optimism-rpc.publicnode.com', 'https://api.blockvectra.com/v1/op_mainnet/public'] },
  bnb: { label: 'BNB Smart Chain', rpcs: ['https://bsc-rpc.publicnode.com', 'https://api.blockvectra.com/v1/bsc_mainnet/public'] },
  avalanche: { label: 'Avalanche C-Chain', rpcs: ['https://avalanche-c-chain-rpc.publicnode.com', 'https://api.blockvectra.com/v1/avax_mainnet/public'] },
  hyperevm: { label: 'HyperEVM', rpcs: ['https://hyperliquid-rpc.publicnode.com', 'https://api.blockvectra.com/v1/hyperevm_mainnet/public'] },
  linea: { label: 'Linea', rpcs: ['https://linea-rpc.publicnode.com'] },
  scroll: { label: 'Scroll', rpcs: ['https://scroll-rpc.publicnode.com'] },
  mantle: { label: 'Mantle', rpcs: ['https://mantle-rpc.publicnode.com'] },
  gnosis: { label: 'Gnosis', rpcs: ['https://gnosis-rpc.publicnode.com'] },
  celo: { label: 'Celo', rpcs: ['https://celo-rpc.publicnode.com'] },
  sonic: { label: 'Sonic', rpcs: ['https://sonic-rpc.publicnode.com'] },
  berachain: { label: 'Berachain', rpcs: ['https://berachain-rpc.publicnode.com'] },
  unichain: { label: 'Unichain', rpcs: ['https://unichain-rpc.publicnode.com'] },
  cronos: { label: 'Cronos', rpcs: ['https://cronos-evm.publicnode.com'] }
}
export const BURN = [
  { address: '0x0000000000000000000000000000000000000000', label: 'zero address' },
  { address: '0x000000000000000000000000000000000000dEaD', label: '0x...dEaD burn address' }
]
// CoinGecko asset-platform ids for contract lookups (api.coingecko.com, keyless; terms in SWAP-REPORT.md).
const GECKO_PLATFORM = {
  ethereum: 'ethereum', polygon: 'polygon-pos', arbitrum: 'arbitrum-one', base: 'base', optimism: 'optimistic-ethereum',
  bnb: 'binance-smart-chain', avalanche: 'avalanche', hyperevm: 'hyperevm', linea: 'linea', scroll: 'scroll', mantle: 'mantle',
  gnosis: 'xdai', celo: 'celo', sonic: 'sonic', berachain: 'berachain', unichain: 'unichain', cronos: 'cronos'
}
// CoinGecko's full coin list (symbol + per-chain contract addresses) is cached in memory for ten minutes so a ticker
// lookup costs one request; a second request (search) supplies market-cap ranks only when several tokens share a ticker.
const GECKO_LIST_URL = 'https://api.coingecko.com/api/v3/coins/list?include_platform=true'
const GECKO_LIST_TTL = 10 * 60 * 1000, GECKO_LIST_BACKOFF = 30000
let geckoListCache = null, geckoListFlight = null, geckoListFail = null
export function clearCoinGeckoCache() { geckoListCache = null; geckoListFlight = null; geckoListFail = null }
async function geckoCoinList() {
  if (geckoListCache && Date.now() - geckoListCache.at < GECKO_LIST_TTL) return geckoListCache.list
  // A failed list request is remembered for 30 seconds instead of being retried on every call.
  if (geckoListFail && Date.now() - geckoListFail.at < GECKO_LIST_BACKOFF) throw new SourceError(geckoListFail.message)
  if (geckoListFlight) return geckoListFlight
  geckoListFlight = (async () => {
    try {
      const r = await getJson(GECKO_LIST_URL, { timeout: 15000, tries: 1 })
      if (!Array.isArray(r)) throw new SourceError('CoinGecko returned no coin list')
      geckoListCache = { at: Date.now(), list: r }
      geckoListFail = null
      return r
    } catch (e) {
      const message = e instanceof SourceError ? e.message : `api.coingecko.com: ${e?.message ?? String(e)}`
      geckoListFail = { at: Date.now(), message }
      throw new SourceError(message)
    } finally { geckoListFlight = null }
  })()
  return geckoListFlight
}
// Resolves a ticker outside the built-in list on a stated EVM chain through CoinGecko, then confirms each candidate
// contract on chain by comparing its symbol() with the ticker asked for. Candidates come from CoinGecko's symbol only
// (never its name); every CoinGecko id that lists the same contract address is kept with that address. Never picks
// between two contracts that both fit unless the leader is ranked and every rival is ranked at least 5 times worse.
async function geckoResolveTicker(writtenKey, written, chainName) {
  const platform = GECKO_PLATFORM[chainName]
  if (!platform) return { none: true }
  let list
  try { list = await geckoCoinList() } catch (e) { return { error: e.message } }
  const byAddress = new Map()
  for (const c of list) {
    if (!c || typeof c.symbol !== 'string' || !c.platforms || typeof c.platforms !== 'object') continue
    const address = c.platforms[platform]
    if (typeof address !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(address)) continue
    if (normName(c.symbol) !== writtenKey) continue
    const key = address.toLowerCase(), name = typeof c.name === 'string' && c.name.trim() ? c.name : c.symbol
    let slot = byAddress.get(key)
    if (!slot) { slot = { address, symbol: c.symbol, name, ids: [] }; byAddress.set(key, slot) }
    if (typeof c.id === 'string' && !slot.ids.includes(c.id)) slot.ids.push(c.id)
  }
  // Every CoinGecko id that lists a matched contract address belongs to that contract, whatever its symbol.
  for (const c of list) {
    if (!c || !c.platforms || typeof c.platforms !== 'object') continue
    const address = c.platforms[platform]
    if (typeof address !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(address)) continue
    const slot = byAddress.get(address.toLowerCase())
    if (slot && typeof c.id === 'string' && !slot.ids.includes(c.id)) slot.ids.push(c.id)
  }
  const candidates = [...byAddress.values()]
  if (!candidates.length) return { none: true }
  const checked = []
  for (const c of candidates) {
    let sym
    try { sym = decodeString(await firstOk(chainName, 'eth_call', [{ to: c.address, data: SYM }, 'latest'])) } catch (e) {
      return { error: `its on-chain symbol() could not be read at ${c.address} (${e.message})` }
    }
    checked.push({ ...c, onchainSymbol: sym, match: sym != null && normName(sym) === writtenKey })
  }
  const confirmed = checked.filter(c => c.match), mismatched = checked.filter(c => !c.match)
  if (!confirmed.length) return { unconfirmed: checked }
  if (confirmed.length === 1) return { chosen: confirmed[0], mismatched }
  let ranks = new Map(), ranksNote = ''
  try {
    const s = await getJson(`https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(written)}`, { timeout: 10000, tries: 1 })
    for (const x of Array.isArray(s?.coins) ? s.coins : []) if (Number.isFinite(x.market_cap_rank)) ranks.set(x.id, x.market_cap_rank)
  } catch (e) { ranksNote = `CoinGecko market-cap ranks could not be read (${e.message})` }
  // One rank per contract address: the best rank across every CoinGecko id that lists that address.
  const withRanks = confirmed.map(c => { const rs = c.ids.map(id => ranks.get(id)).filter(Number.isFinite); return { ...c, rank: rs.length ? Math.min(...rs) : null } })
  const ranked = withRanks.filter(c => c.rank != null).sort((a, b) => a.rank - b.rank), top = ranked[0] ?? null
  // Clearly leads only when the top contract is ranked and every rival is also ranked, at least 5 times worse.
  // A missing rank is not a loss, so any unranked rival keeps the ticker ambiguous.
  if (top && withRanks.every(c => c === top || (c.rank != null && c.rank >= 5 * top.rank))) return { chosen: top, others: withRanks.filter(c => c !== top), mismatched }
  return { ambiguous: withRanks, ranksNote }
}
const TOT = '0x18160ddd', DEC = '0x313ce567', SYM = '0x95d89b41', NAME = '0x06fdde03', BAL = '0x70a08231'
const padded = addr => addr.toLowerCase().replace(/^0x/, '').padStart(64, '0')

async function rpc(url, method, params) {
  const r = await getJson(url, { timeout: 12000, tries: 2, body: { jsonrpc: '2.0', id: 1, method, params } })
  if (r?.error || r?.result == null) throw new SourceError(`${new URL(url).host}: ${r?.error?.message ?? 'no result'}`)
  return r.result
}
const norm = x => { try { return BigInt(x) } catch { return String(x).toLowerCase() } }
// Archive fallbacks: keyless nodes whose terms are silent on automated use and commercial reuse (not confirmed; see
// SWAP-REPORT.md). They are asked only when both allowing providers above fail, which happens for eth_call and
// eth_getCode at a block older than the allowing nodes keep state for: PublicNode answers such a request with
// "Archive requests require a personal token" and BlockVectra says historical state is not available beyond the most
// recent blocks. No allowing provider gives historical state keyless.
const ARCHIVE = {
  ethereum: ['https://mainnet.rpc.sentio.xyz', 'https://ethereum-public.nodies.app'],
  polygon: ['https://matic.rpc.sentio.xyz', 'https://polygon.drpc.org'],
  arbitrum: ['https://arbitrum-one.rpc.sentio.xyz', 'https://arbitrum-one-public.nodies.app'],
  base: ['https://base.rpc.sentio.xyz', 'https://base-public.nodies.app']
}
// First provider to answer wins; a second one is given a few seconds to confirm or contradict it.
async function readFrom(urls, method, params) {
  const calls = urls.map(async u => ({ host: new URL(u).host, value: norm(await rpc(u, method, params)) }))
  let first
  try { first = await Promise.any(calls) } catch (e) { throw new SourceError((e.errors ?? [e]).map(x => x.message).join('; ')) }
  const others = calls.map(p => p.then(v => v.host !== first.host ? v : Promise.reject(new Error('same host'))))
  const second = await Promise.race([Promise.any(others).catch(() => null), new Promise(r => setTimeout(r, 4000, null))])
  if (second && second.value !== first.value) throw new SourceError(`${first.host} and ${second.host} disagree`)
  return { value: first.value, hosts: [first.host, second?.host].filter(Boolean) }
}
async function read(chain, method, params) {
  const archive = ARCHIVE[chain]
  let primary
  try { primary = await readFrom(CHAINS[chain].rpcs, method, params) }
  catch (e) {
    if (!archive || /disagree/.test(e.message)) throw e
    try { return await readFrom(archive, method, params) } catch (e2) { throw new SourceError(`${e.message}; archive fallback: ${e2.message}`) }
  }
  // When only one of the two allowing providers answered (for example at a block one of them no longer keeps),
  // an archive provider is asked to confirm the same value as the second source.
  if (primary.hosts.length < 2 && archive) {
    try {
      const second = await readFrom(archive, method, params)
      if (second.value !== primary.value) throw new SourceError(`${primary.hosts[0]} and ${second.hosts[0]} disagree`)
      return { value: primary.value, hosts: [...primary.hosts, second.hosts[0]] }
    } catch (e) { if (/disagree/.test(e.message)) throw e }
  }
  return primary
}
const firstOk = async (chain, method, params) => {
  const tryOn = urls => Promise.any(urls.map(u => rpc(u, method, params)))
  try { return await tryOn(CHAINS[chain].rpcs) } catch (e) {
    const archive = ARCHIVE[chain]
    if (!archive) throw new SourceError((e.errors ?? [e]).map(x => x.message).join('; '))
    try { return await tryOn(archive) } catch (e2) { throw new SourceError([...(e.errors ?? [e]), ...(e2.errors ?? [e2])].map(x => x.message).join('; ')) }
  }
}

// An ABI-encoded string, or a bytes32 string as some older tokens return.
export function decodeString(hex) {
  if (typeof hex !== 'string' || !hex.startsWith('0x') || hex.length < 66) return null
  const b = hex.slice(2)
  try {
    const off = Number(BigInt('0x' + b.slice(0, 64)))
    if (Number.isInteger(off) && off * 2 + 64 <= b.length) {
      const len = Number(BigInt('0x' + b.slice(off * 2, off * 2 + 64)))
      if (len >= 0 && len < 200 && off * 2 + 64 + len * 2 <= b.length) {
        const s = Buffer.from(b.slice(off * 2 + 64, off * 2 + 64 + len * 2), 'hex').toString('utf8').replace(/\0+$/, '').trim()
        if (s) return s
      }
    }
  } catch { /* falls through to bytes32 */ }
  const raw = Buffer.from(b.slice(0, 64), 'hex').toString('utf8').replace(/\0+$/, '').trim()
  return /^[\x20-\x7e]+$/.test(raw) ? raw : null
}

// The whole-token amount a raw integer stands for with `decimals` decimals.
export function wholeOf(raw, decimals) {
  const s = BigInt(raw).toString().padStart(decimals + 1, '0')
  const whole = s.slice(0, s.length - decimals) || '0', frac = decimals ? s.slice(-decimals) : ''
  return Number(frac ? `${whole}.${frac}` : whole)
}

// ---- Chains, token names and native coins ----
// A chain word inside a token's name ("Wrapped Bitcoin", "Binance USD", "Polygon Ecosystem Token",
// "Ethereum Name Service", "Arbitrum") is never read as the chain. A chain is taken only from the
// chain field, a network phrase ("on Ethereum", "Polygon PoS"), a parenthetical chain ("USDC (arbitrum)"),
// or a bare trailing chain word after a token that is not itself a known token name.
const CHAIN_ALIASES = [
  ['bitcoin-cash', 'bitcoin\\s+cash|bch'],
  ['ethereum-classic', 'ethereum\\s+classic|etc'],
  ['ethereum', 'ethereum|ether|eth'],
  ['polygon', 'polygon|matic'],
  ['arbitrum', 'arbitrum|arb'],
  ['bitcoin', 'bitcoin|btc|xbt'],
  ['litecoin', 'litecoin|ltc'],
  ['dogecoin', 'dogecoin|doge'],
  ['solana', 'solana|sol'],
  ['xrp', 'xrp|ripple|xrpl'],
  ['cardano', 'cardano|ada'],
  ['bnb', 'binance\\s+smart\\s+chain|binance\\s+chain|bnb\\s+smart\\s+chain|bnb\\s+chain|bsc|bnb'],
  ['tron', 'tron|trx'],
  ['stellar', 'stellar|xlm'],
  ['polkadot', 'polkadot|dot'],
  ['avalanche', 'avalanche|avax'],
  ['cosmos', 'cosmos|atom'],
  ['monero', 'monero|xmr'],
  ['near', 'near'],
  ['optimism', 'optimism|op\\s+mainnet'],
  ['hyperevm', 'hyper\\s*evm|hyperliquid(?:\\s+(?:evm|hyperevm))?'],
  ['linea', 'linea'],
  ['scroll', 'scroll'],
  ['mantle', 'mantle'],
  ['gnosis', 'gnosis|xdai'],
  ['celo', 'celo'],
  ['sonic', 'sonic'],
  ['berachain', 'berachain|bera'],
  ['unichain', 'unichain'],
  ['cronos', 'cronos'],
  ['base', 'base']
]
const CHAIN_ALT = CHAIN_ALIASES.map(([, re]) => `(?:${re})`).join('|')
const CHAIN_SUFFIX = '(?:\\s+(?:mainnet|pos|one|smart\\s*chain|c[ -]?chain|chain|network|blockchain))?'
const KNOWN_CHAINS = new Set(CHAIN_ALIASES.map(([c]) => c))
export function knownChainWord(word) {
  const s = String(word ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
  if (!s) return null
  if (/^(bitcoin cash|bch)\b/.test(s)) return 'bitcoin-cash'
  if (/^(ethereum classic|etc)\b/.test(s)) return 'ethereum-classic'
  if (/^(ethereum|ether|eth|mainnet|l1)\b/.test(s)) return 'ethereum'
  if (/^(polygon|matic)\b/.test(s)) return 'polygon'
  if (/^arb(itrum)?\b/.test(s)) return 'arbitrum'
  if (/^(bitcoin|btc|xbt)\b/.test(s)) return 'bitcoin'
  if (/^(litecoin|ltc)\b/.test(s)) return 'litecoin'
  if (/^(dogecoin|doge)\b/.test(s)) return 'dogecoin'
  if (/^(solana|sol)\b/.test(s)) return 'solana'
  if (/^(xrp|ripple|xrpl)\b/.test(s)) return 'xrp'
  if (/^(cardano|ada)\b/.test(s)) return 'cardano'
  if (/^(binance|bnb|bsc)\b/.test(s)) return 'bnb'
  if (/^(tron|trx)\b/.test(s)) return 'tron'
  if (/^(stellar|xlm)\b/.test(s)) return 'stellar'
  if (/^(polkadot|dot)\b/.test(s)) return 'polkadot'
  if (/^(avalanche|avax)\b/.test(s)) return 'avalanche'
  if (/^(cosmos|atom)\b/.test(s)) return 'cosmos'
  if (/^(monero|xmr)\b/.test(s)) return 'monero'
  if (/^near\b/.test(s)) return 'near'
  if (/^(optimism|op\s+mainnet)\b/.test(s)) return 'optimism'
  if (/^(hyper\s*evm|hyperevm|hyperliquid)\b/.test(s)) return 'hyperevm'
  if (/^linea\b/.test(s)) return 'linea'
  if (/^scroll\b/.test(s)) return 'scroll'
  if (/^mantle\b/.test(s)) return 'mantle'
  if (/^(gnosis|xdai)\b/.test(s)) return 'gnosis'
  if (/^celo\b/.test(s)) return 'celo'
  if (/^sonic\b/.test(s)) return 'sonic'
  if (/^(berachain|bera)\b/.test(s)) return 'berachain'
  if (/^unichain\b/.test(s)) return 'unichain'
  if (/^cronos\b/.test(s)) return 'cronos'
  if (/^base\b/.test(s)) return 'base'
  return null
}
export function canonicalChainWord(word) {
  const s = String(word ?? '').toLowerCase().trim()
  return knownChainWord(s) ?? chainOf(s)
}

const tidy = s => s.replace(/[()\[\]{}]/g, ' ').replace(/\b(?:on|at|in|of|the|for|chain|network)\b\s*$/i, ' ').replace(/[^A-Za-z0-9 .\-]/g, ' ').replace(/\s+/g, ' ').trim()
const fold = s => String(s ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const normName = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '')
// Token names that contain a chain word or differ from the on-chain name.
const TOKEN_ALIASES = { wrappedbitcoin: 'WBTC', wrappedether: 'WETH', binanceusd: 'BUSD', polygon: 'POL', polygontoken: 'POL' }

// Native coins: the chain's own coin, not an ERC-20 contract. Each figure says what kind it is:
// "bitcoin"/"litecoin" are issued supply computed from block height and the subsidy schedule;
// "dogecoin" is the Dogechain explorer API's supply figure at the chain tip;
// "solana" is read on-chain by getSupply; "xrpl" from the validated ledger's total_coins;
// "koios" from Cardano epoch totals (issued supply plus reserves); "aggregator" is the total supply
// reported by a market-data aggregator (CoinGecko), not read from the chain.
const NATIVE = {
  BTC: { symbol: 'BTC', name: 'Bitcoin', chain: 'bitcoin', chainLabel: 'Bitcoin', decimals: 8, gecko: 'bitcoin', aliases: ['XBT'], chains: ['bitcoin', 'btc', 'xbt'], method: 'bitcoin' },
  LTC: { symbol: 'LTC', name: 'Litecoin', chain: 'litecoin', chainLabel: 'Litecoin', decimals: 8, gecko: 'litecoin', aliases: [], chains: ['litecoin', 'ltc'], method: 'litecoin' },
  DOGE: { symbol: 'DOGE', name: 'Dogecoin', chain: 'dogecoin', chainLabel: 'Dogecoin', decimals: 8, gecko: 'dogecoin', aliases: [], chains: ['dogecoin', 'doge'], method: 'dogecoin' },
  SOL: { symbol: 'SOL', name: 'Solana', chain: 'solana', chainLabel: 'Solana', decimals: 9, gecko: 'solana', aliases: [], chains: ['solana', 'sol'], method: 'solana' },
  XRP: { symbol: 'XRP', name: 'XRP', chain: 'xrp', chainLabel: 'the XRP Ledger', decimals: 6, gecko: 'ripple', aliases: ['RIPPLE', 'XRPLEDGER'], chains: ['xrp', 'ripple', 'xrpl', 'xrp ledger'], method: 'xrpl' },
  BNB: { symbol: 'BNB', name: 'BNB', chain: 'bnb', chainLabel: 'BNB Smart Chain', decimals: 18, gecko: 'binancecoin', aliases: ['BINANCE COIN', 'BINANCE'], chains: ['bnb', 'bsc', 'binance', 'binance smart chain', 'binance chain', 'bnb smart chain', 'bnb chain'], method: 'aggregator' },
  ADA: { symbol: 'ADA', name: 'Cardano', chain: 'cardano', chainLabel: 'Cardano', decimals: 6, gecko: 'cardano', aliases: [], chains: ['cardano', 'ada'], method: 'koios' },
  ETH: { symbol: 'ETH', name: 'Ether', chain: 'ethereum', chainLabel: 'Ethereum', decimals: 18, gecko: 'ethereum', aliases: ['ETHER', 'ETHEREUM'], chains: ['ethereum', 'eth', 'ether', 'mainnet'], method: 'aggregator' },
  BCH: { symbol: 'BCH', name: 'Bitcoin Cash', chain: 'bitcoin-cash', chainLabel: 'Bitcoin Cash', decimals: 8, gecko: 'bitcoin-cash', aliases: [], chains: ['bitcoin cash', 'bch'], method: 'aggregator' },
  TRX: { symbol: 'TRX', name: 'TRON', chain: 'tron', chainLabel: 'TRON', decimals: 6, gecko: 'tron', aliases: ['TRON'], chains: ['tron', 'trx'], method: 'aggregator' },
  XLM: { symbol: 'XLM', name: 'Stellar', chain: 'stellar', chainLabel: 'Stellar', decimals: 7, gecko: 'stellar', aliases: ['STELLAR LUMENS', 'LUMENS'], chains: ['stellar', 'xlm'], method: 'aggregator' },
  DOT: { symbol: 'DOT', name: 'Polkadot', chain: 'polkadot', chainLabel: 'Polkadot', decimals: 10, gecko: 'polkadot', aliases: ['POLKADOT'], chains: ['polkadot', 'dot'], method: 'aggregator' },
  AVAX: { symbol: 'AVAX', name: 'Avalanche', chain: 'avalanche', chainLabel: 'Avalanche', decimals: 18, gecko: 'avalanche-2', aliases: [], chains: ['avalanche', 'avax'], method: 'aggregator' },
  ATOM: { symbol: 'ATOM', name: 'Cosmos', chain: 'cosmos', chainLabel: 'Cosmos Hub', decimals: 6, gecko: 'cosmos', aliases: ['COSMOS', 'COSMOS HUB'], chains: ['cosmos', 'atom', 'cosmos hub'], method: 'aggregator' },
  ETC: { symbol: 'ETC', name: 'Ethereum Classic', chain: 'ethereum-classic', chainLabel: 'Ethereum Classic', decimals: 18, gecko: 'ethereum-classic', aliases: [], chains: ['ethereum classic', 'etc'], method: 'aggregator' },
  XMR: { symbol: 'XMR', name: 'Monero', chain: 'monero', chainLabel: 'Monero', decimals: 12, gecko: 'monero', aliases: [], chains: ['monero', 'xmr'], method: 'aggregator' },
  NEAR: { symbol: 'NEAR', name: 'NEAR Protocol', chain: 'near', chainLabel: 'NEAR', decimals: 24, gecko: 'near', aliases: ['NEAR PROTOCOL'], chains: ['near', 'near protocol'], method: 'aggregator' }
}
function findNative(symbol) {
  if (!symbol) return null
  const nk = normName(symbol)
  if (!nk) return null
  for (const coin of Object.values(NATIVE)) {
    const keys = [coin.symbol, coin.name, ...(coin.aliases ?? [])].map(normName)
    keys.push(normName(coin.name) + normName(coin.symbol), normName(coin.symbol) + normName(coin.name))
    if (keys.includes(nk)) return coin
  }
  return null
}
function findNativeByChain(chain) {
  if (!chain) return null
  const c = String(chain).toLowerCase().trim(), canon = knownChainWord(c)
  for (const coin of Object.values(NATIVE)) if (coin.chains.includes(c) || coin.chains.includes(canon)) return coin
  return null
}
function nativeAcceptsChain(coin, chain) {
  const c = String(chain ?? '').toLowerCase().trim(), canon = knownChainWord(c)
  return c === coin.chain || coin.chains.includes(c) || coin.chains.includes(canon) || canon === coin.chain
}
function nativeByChainWord(word) {
  const w = String(word ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
  if (!w) return null
  const canon = knownChainWord(w) ?? w
  for (const coin of Object.values(NATIVE)) if (coin.chain === canon || nativeAcceptsChain(coin, w) || coin.chains.some(a => knownChainWord(a) === canon)) return coin
  return null
}
const nativeKeys = coin => [coin.symbol, coin.name, ...(coin.aliases ?? [])].map(normName)
// A native coin named in words with its chain ("Ethereum's ether", "the Bitcoin coin", "Solana's SOL",
// "ether (ETH)") is the chain's own coin, not a token contract. Wrapped or bridged names ("Wrapped Ether",
// "ether on BNB Smart Chain") do not match and keep their token handling.
function nativeFromWords(raw, explicit) {
  let s = String(raw ?? '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()
  if (!s) return null
  let trailChain = null
  const onRe = new RegExp(`\\s+(?:on|at|in|over|via)\\s+(?:the\\s+)?(${CHAIN_ALT})${CHAIN_SUFFIX}$`, 'i')
  const om = s.match(onRe)
  if (om) {
    trailChain = knownChainWord(om[0].replace(/^\s+(?:on|at|in|over|via)\s+(?:the\s+)?/i, ''))
    if (!trailChain) return null
    s = s.slice(0, om.index).trim()
  }
  let paren = null
  const pm = s.match(/\(([^()]{1,60})\)/)
  if (pm) { paren = pm[1].trim(); s = (s.slice(0, pm.index) + ' ' + s.slice(pm.index + pm[0].length)).replace(/\s+/g, ' ').trim() }
  s = s.replace(/^the\s+/i, '').trim()
  if (!s) return null
  let coin = null
  const poss = s.match(/^(.+?)\s*'s\s+(.+)$/i)
  if (poss) {
    const byChain = nativeByChainWord(poss[1])
    if (byChain) {
      let r = poss[2].trim().replace(/^(?:the\s+)?(?:native|own|main|official)\s+/i, '').replace(/^(?:coin|token|currency|asset)\s+/i, '').replace(/\s+(?:coin|token|currency|asset)$/i, '').trim()
      if (!r || /^(?:coin|token|currency|asset)$/i.test(r) || nativeKeys(byChain).includes(normName(r))) coin = byChain
    }
  }
  if (!coin) {
    const c1 = s.match(/^(.+?)\s+(?:native\s+)?(?:coin|currency)$/i) ?? s.match(/^(.+?)\s+native\s+(?:token|asset)$/i)
    if (c1) coin = nativeByChainWord(c1[1]) ?? findNative(c1[1])
  }
  if (!coin) coin = findNative(s.replace(/^native\s+/i, '').trim())
  if (!coin) return null
  if (paren !== null) {
    const k = normName(paren)
    if (!nativeKeys(coin).includes(k) && !nativeAcceptsChain(coin, paren) && canonicalChainWord(paren) !== coin.chain) return null
  }
  if (trailChain && !nativeAcceptsChain(coin, trailChain)) return null
  const exp = explicit && String(explicit).trim() ? String(explicit).trim() : null
  if (exp && !nativeAcceptsChain(coin, exp)) return null
  return { symbol: coin.symbol, chain: exp ?? trailChain ?? null }
}

const EVM_CHAINS = Object.keys(CONTRACTS)
const TOKEN_CHAINS = [...EVM_CHAINS, 'solana']
const CHAIN_LIST = `${EVM_CHAINS.join(', ')} for ERC-20 contracts, and Solana for SPL tokens`
const ALL_SYMBOLS = [...new Set([...Object.values(CONTRACTS).flatMap(t => Object.keys(t)), ...Object.keys(SPL)])].sort()
const NATIVE_LIST = Object.values(NATIVE).map(c => c.symbol).join(', ')
const PROTECTED_PHRASES = new Set()
for (const c of EVM_CHAINS) for (const e of Object.values(CONTRACTS[c])) { PROTECTED_PHRASES.add(normName(e.name)); PROTECTED_PHRASES.add(normName(e.symbol)) }
for (const e of Object.values(SPL)) { PROTECTED_PHRASES.add(normName(e.name)); PROTECTED_PHRASES.add(normName(e.symbol)) }
for (const k of Object.keys(TOKEN_ALIASES)) PROTECTED_PHRASES.add(k)
for (const coin of Object.values(NATIVE)) {
  for (const k of [coin.symbol, coin.name, ...(coin.aliases ?? [])]) PROTECTED_PHRASES.add(normName(k))
  PROTECTED_PHRASES.add(normName(coin.name) + normName(coin.symbol))
}

const PAREN_CHAIN_OK = new Set(['ethereum', 'polygon', 'polygon pos', 'arbitrum', 'arbitrum one', 'base', 'bitcoin', 'bitcoin mainnet', 'solana', 'solana mainnet', 'bnb chain', 'bnb smart chain', 'binance smart chain', 'binance chain', 'bsc', 'bitcoin cash', 'ethereum classic', 'litecoin', 'dogecoin', 'cardano', 'tron', 'stellar', 'polkadot', 'avalanche', 'avalanche c-chain', 'avax', 'cosmos', 'monero', 'near', 'optimism', 'optimism mainnet', 'op mainnet', 'hyperevm', 'hyper evm', 'hyperliquid', 'linea', 'scroll', 'mantle', 'gnosis', 'xdai', 'celo', 'sonic', 'berachain', 'bera', 'unichain', 'cronos'])

// Base58 (Bitcoin alphabet): Solana public keys and signatures. A public key decodes to 32 bytes, a signature to 64.
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
export function base58Decode(s) {
  if (typeof s !== 'string' || !s.length || [...s].some(ch => !B58.includes(ch))) return null
  let n = 0n
  for (const ch of s) n = n * 58n + BigInt(B58.indexOf(ch))
  const bytes = []
  while (n > 0n) { bytes.unshift(Number(n & 255n)); n >>= 8n }
  let zeros = 0
  for (const ch of s) { if (ch === '1') zeros++; else break }
  return Uint8Array.from([...new Array(zeros).fill(0), ...bytes])
}
export const isSolanaAddress = s => typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s) && base58Decode(s)?.length === 32

export function parseToken(raw, chainField) {
  const nw = nativeFromWords(raw, chainField && String(chainField).trim() ? String(chainField).trim() : null)
  if (nw) return { address: null, symbol: nw.symbol, chain: nw.chain }
  let text = String(raw ?? '').trim()
  const explicit = chainField && String(chainField).trim() ? String(chainField).trim() : null
  let namedChain = null
  // 1. A network phrase: "USDC on Polygon", "WBTC on Ethereum", "SOL on Solana", "in Base".
  const onRe = new RegExp(`\\b(?:on|at|in|over|via)\\s+(?:the\\s+)?(${CHAIN_ALT})${CHAIN_SUFFIX}\\b`, 'i')
  let m = text.match(onRe)
  if (m) {
    namedChain = knownChainWord(m[0].replace(/^(?:on|at|in|over|via)\s+(?:the\s+)?/i, ''))
    text = (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).trim()
  }
  // 2. A chain word with a network suffix: "USDC Polygon PoS", "Ethereum mainnet", "BNB Chain".
  if (!namedChain) {
    const suffixRe = new RegExp(`\\b(${CHAIN_ALT})\\s+(?:mainnet|pos|one|smart\\s+chain|chain|network|blockchain)\\b`, 'i')
    m = text.match(suffixRe)
    if (m) { namedChain = knownChainWord(m[1]); text = (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).trim() }
  }
  // 3. A contract address (0x...) or a Solana SPL mint address (base58, 32 bytes).
  const am = text.match(/0x[0-9a-fA-F]{40}\b/)
  let address = am ? am[0] : null
  if (am) text = text.replace(am[0], ' ')
  else for (const bm of text.matchAll(/(?<![0-9A-Za-z])[1-9A-HJ-NP-Za-km-z]{32,44}(?![0-9A-Za-z])/g)) {
    if (isSolanaAddress(bm[0])) { address = bm[0]; text = (text.slice(0, bm.index) + ' ' + text.slice(bm.index + bm[0].length)).trim(); break }
  }
  // 4. Brackets: a chain in brackets ("USDC (arbitrum)", "USDC (eth)") is a chain; a ticker or name
  //    ("Shiba Inu (SHIB)", "USDC (USD Coin)") is part of the token. "Ethereum (ETH)" keeps ETH as the ticker.
  let paren = null
  const pm = text.match(/\(([^()]{1,60})\)/)
  if (pm) {
    const innerRaw = pm[1].trim(), innerNorm = innerRaw.toLowerCase().replace(/\s+/g, ' ')
    const outerSym = tidy(text.replace(pm[0], ' ')).toUpperCase()
    const innerTicker = innerRaw.toUpperCase()
    const natOuter = findNative(outerSym)
    const outerAlias = TOKEN_ALIASES[normName(outerSym)] ?? null
    const innerIsKnownToken = EVM_CHAINS.some(c => Object.values(CONTRACTS[c]).some(e => normName(e.symbol) === normName(innerRaw) || e.symbol.toUpperCase() === innerTicker)) || Object.values(TOKEN_ALIASES).includes(innerTicker)
    const isTickerOfOuter = (natOuter && natOuter.symbol === innerTicker) || outerAlias === innerTicker || (outerAlias && innerIsKnownToken) || EVM_CHAINS.some(c => Object.values(CONTRACTS[c]).some(e => e.symbol === innerTicker && normName(e.name) === normName(outerSym)))
    const innerChain = PAREN_CHAIN_OK.has(innerNorm) ? knownChainWord(innerNorm) : (/\s/.test(innerNorm) ? null : (outerSym && !isTickerOfOuter ? knownChainWord(innerNorm) : null))
    if (!namedChain && innerChain) {
      namedChain = innerChain
      text = text.replace(pm[0], ' ')
    } else {
      paren = tidy(innerRaw)
      text = text.replace(pm[0], ' ')
    }
  }
  // 5. A bare trailing chain word ("USDC Polygon") only when the whole wording is not a known token name.
  const wholeKey = normName(tidy(text))
  if (!namedChain && !PROTECTED_PHRASES.has(wholeKey)) {
    const tailRe = new RegExp(`^(.+?)\\s+(${CHAIN_ALT})${CHAIN_SUFFIX}$`, 'i')
    const tm = text.trim().match(tailRe)
    if (tm) { namedChain = knownChainWord(tm[2]); text = tm[1] }
  }
  let symbol = tidy(text).toUpperCase() || null
  if (paren) {
    const inner = paren.toUpperCase(), tickerLike = !/\s/.test(inner) && inner.length <= 12 && /^[A-Z0-9.$-]+$/.test(inner) && /[A-Z]/.test(inner)
    if (tickerLike || !symbol) symbol = inner
  }
  if (explicit && namedChain) {
    const e1 = canonicalChainWord(explicit), e2 = canonicalChainWord(namedChain)
    if (e1 !== e2) return { fault: invalid(`The token names the chain ${namedChain} but the chain field says ${explicit}; name one chain.`, ['one chain']) }
  }
  return { address, symbol, chain: explicit ?? namedChain }
}

async function resolveToken(parsed) {
  const chainInput = parsed.chain
  const chainName = chainInput ? canonicalChainWord(chainInput) : null
  if (chainName && !Object.hasOwn(CHAINS, chainName) && chainName !== 'solana') return { fault: unknown(`${chainInput} is not covered for token contracts. Token contracts covered: ERC-20 on ${EVM_CHAINS.join(', ')}, and SPL tokens on Solana. Native coins covered: ${NATIVE_LIST}.`, [`a data source for ${chainInput}`]) }
  if (parsed.address) {
    if (!/^0x/i.test(parsed.address)) {
      const mint = parsed.address
      if (chainName && chainName !== 'solana') return { fault: unknown(`${mint} is a Solana SPL mint address, not an ERC-20 contract on ${chainName}.`, [`a contract address on ${chainName}`]) }
      return { chain: 'solana', address: mint, entry: SPL_BY_MINT.get(mint) ?? null }
    }
    const addr = parsed.address.toLowerCase(), findOn = c => Object.values(CONTRACTS[c]).find(e => e.address.toLowerCase() === addr) ?? null
    if (chainName === 'solana') return { fault: unknown(`${parsed.address} is an EVM contract address (0x...), not a Solana SPL mint address.`, ['a Solana SPL mint address']) }
    if (chainName) {
      // Look on the named chain first. If it is not in that chain's built-in list, read the address on the named chain
      // itself (an address documented on another chain may be a different, real contract there, like WETH on OP).
      const here = findOn(chainName)
      return here ? { chain: chainName, address: here.address, entry: here } : { chain: chainName, address: addr, entry: null }
    }
    let found = null
    for (const c of EVM_CHAINS) { const e = findOn(c); if (e && !found) found = { chain: c, entry: e } }
    if (found) return { chain: found.chain, address: found.entry.address, entry: found.entry }
    return { chain: 'ethereum', address: addr, entry: null }
  }
  const written = parsed.symbol
  if (!written) return { fault: unknown('No token symbol or contract address was found in the request.', ['a token symbol or contract address']) }
  const writtenKey = normName(written)
  const alias = TOKEN_ALIASES[writtenKey] ?? Object.entries(TOKEN_ALIASES).find(([k, v]) => writtenKey === k + normName(v) || writtenKey === normName(v) + k)?.[1] ?? null
  const lookup = c => {
    const t = CONTRACTS[c]; if (Object.hasOwn(t, written)) return t[written]
    if (alias && Object.hasOwn(t, alias)) return t[alias]
    const nk = writtenKey
    return Object.values(t).find(e => normName(e.name) === nk || normName(e.symbol) === nk || nk === normName(e.name) + normName(e.symbol) || nk === normName(e.symbol) + normName(e.name)) ?? null
  }
  const splLookup = () => {
    if (Object.hasOwn(SPL, written)) return SPL[written]
    return Object.values(SPL).find(e => normName(e.name) === writtenKey || normName(e.symbol) === writtenKey || writtenKey === normName(e.name) + normName(e.symbol) || writtenKey === normName(e.symbol) + normName(e.name)) ?? null
  }
  if (chainName === 'solana') {
    const entry = splLookup()
    if (entry) return { chain: 'solana', address: entry.mint, entry }
    const elsewhere = EVM_CHAINS.filter(c => lookup(c))
    const why = elsewhere.length ? ` It is documented on ${elsewhere.join(' and ')}; name that chain or give the contract address.` : ''
    return { fault: unknown(`"${written}" is not in this service's fixed list of documented SPL token mints on Solana.${why}`, ['a documented Solana SPL token ticker or the mint address']) }
  }
  if (chainName) {
    const entry = lookup(chainName)
    if (entry) return { chain: chainName, address: entry.address, entry }
    const elsewhere = [...EVM_CHAINS.filter(c => c !== chainName && lookup(c)), ...(splLookup() ? ['solana'] : [])]
    const why = elsewhere.length ? ` It is documented on ${elsewhere.join(' and ')}; name that chain or give the contract address.` : ''
    const label = CHAINS[chainName]?.label ?? chainName
    if (chainName !== 'solana' && GECKO_PLATFORM[chainName]) {
      const g = await geckoResolveTicker(writtenKey, written, chainName)
      if (g.chosen) {
        const c = g.chosen
        return {
          chain: chainName, address: c.address, entry: { address: c.address, symbol: c.symbol, name: c.name },
          resolved: { written, id: c.id, name: c.name, symbol: c.symbol, onchainSymbol: c.onchainSymbol, others: g.others ?? [], mismatched: g.mismatched ?? [] }
        }
      }
      if (g.ambiguous) {
        const list = g.ambiguous.map(c => `${c.name} (${c.symbol}) at ${c.address}${c.rank != null ? `, CoinGecko market-cap rank ${c.rank}` : ', unranked by CoinGecko'}`).join('; ')
        return { fault: unknown(`"${written}" on ${label} is ambiguous: ${g.ambiguous.length} different tokens with that ticker exist on ${label} in CoinGecko's public list and each returns a matching symbol() on chain: ${list}. None clearly leads${g.ranksNote ? `; ${g.ranksNote}` : ' by CoinGecko market-cap rank'}. Give the contract address on ${label} to read one token's total supply.`, [`the contract address of the ${written} token on ${label}`]) }
      }
      if (g.unconfirmed) {
        const list = g.unconfirmed.map(c => `${c.address} (CoinGecko lists it as ${c.name}, ${c.symbol}; on-chain symbol() ${c.onchainSymbol == null ? 'returned nothing' : `returned "${c.onchainSymbol}"`})`).join('; ')
        return { fault: unknown(`CoinGecko's public list maps "${written}" on ${label} to ${list}, so its symbol() does not confirm the ticker on chain. Give the contract address on ${label} to read one token's total supply.`, [`the contract address on ${label}`]) }
      }
      if (g.error) return { fault: unknown(`CoinGecko's public API could not resolve "${written}" on ${label}: ${g.error}. Give the contract address on ${label} to read its total supply.`, [`the contract address on ${label}, or a working CoinGecko public API`]) }
      return { fault: unknown(`"${written}" was not found on ${label} in CoinGecko's public token list either.${why} Give the contract address on ${label} to read a token's total supply.`, [`the contract address on ${label}`]) }
    }
    return { fault: unknown(`"${written}" is not in this service's fixed list of documented token contracts on ${chainName}.${why}`, [`a documented ${chainName} token symbol or a contract address`]) }
  }
  const hits = EVM_CHAINS.map(c => { const entry = lookup(c); return entry && { chain: c, entry } }).filter(Boolean)
  const spl = splLookup()
  if (spl) hits.push({ chain: 'solana', entry: spl })
  if (!hits.length) return { fault: unknown(`"${written}" is not in this service's fixed list of documented token contracts (${ALL_SYMBOLS.join(', ')}). Give the contract address and its chain to read any ERC-20 token's totalSupply(), or a Solana SPL mint address for an SPL token.`, ['a documented token symbol or the contract address and its chain']) }
  const first = hits[0]
  return { chain: first.chain, address: first.chain === 'solana' ? first.entry.mint : first.entry.address, entry: first.entry, alsoOn: hits.slice(1).map(h => h.chain) }
}

// ---- Bitcoin issued supply ----
// Cumulative block subsidy for blocks 0 through `height` (inclusive), in satoshis: 50 BTC per block, halving every
// 210,000 blocks. This is the subsidy schedule; it assumes every subsidy was claimed, so circulation can be slightly lower.
export function bitcoinIssuedSats(height) {
  let total = 0n
  for (let epoch = 0; epoch < 33; epoch++) {
    const start = epoch * 210000, end = start + 210000 - 1
    if (height < start) break
    const blocks = Math.min(height, end) - start + 1
    total += BigInt(blocks) * (5000000000n >> BigInt(epoch))
  }
  return total
}
async function plainText(url, timeout = 12000) {
  const res = await fetch(url, { headers: { accept: 'text/plain, application/json', 'user-agent': 'pilot-miner/0.1' }, signal: AbortSignal.timeout(timeout) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.text()
}
// Bitcoin block height from two keyless Bitcoin Core JSON-RPC endpoints: PublicNode and BlockVectra
// (bitcoin-rpc.publicnode.com and api.blockvectra.com/v1/bitcoin_mainnet/public).
async function bitcoinHeight(url, name) {
  const info = await getJson(url, { timeout: 12000, tries: 1, body: { jsonrpc: '2.0', id: 1, method: 'getblockchaininfo', params: [] } })
  const height = Number(info?.result?.blocks)
  if (!Number.isInteger(height) || height < 0) throw new Error(`${name} returned no block height`)
  let time = null
  const hash = info.result.bestblockhash
  if (typeof hash === 'string' && /^[0-9a-f]{64}$/i.test(hash)) {
    try {
      const hdr = await getJson(url, { timeout: 12000, tries: 1, body: { jsonrpc: '2.0', id: 1, method: 'getblockheader', params: [hash, true] } })
      if (Number.isFinite(Number(hdr?.result?.time)) && Number(hdr.result.time) > 0) time = new Date(Number(hdr.result.time) * 1000).toISOString()
    } catch { /* the block time stays unknown if the header cannot be read */ }
  }
  return { host: name, height, time }
}
async function bitcoinHeights() {
  const sources = [
    bitcoinHeight('https://bitcoin-rpc.publicnode.com', 'bitcoin-rpc.publicnode.com'),
    bitcoinHeight('https://api.blockvectra.com/v1/bitcoin_mainnet/public', 'api.blockvectra.com')
  ]
  const settled = await Promise.allSettled(sources)
  const good = settled.filter(r => r.status === 'fulfilled').map(r => r.value), faults = settled.filter(r => r.status === 'rejected').map(r => r.reason?.message ?? 'failed')
  if (!good.length) throw new SourceError(`bitcoin-rpc.publicnode.com and api.blockvectra.com: ${faults.join('; ')}`)
  return good
}
async function bitcoinSupply(claim, note, at = null) {
  const got = await bitcoinHeights()
  const tip = got.toSorted((a, b) => b.height - a.height)[0].height
  if (at !== null && at > tip) return unknown(`Block ${at} does not exist yet on bitcoin; the latest is ${tip}.`, [`bitcoin reaching block ${at}`])
  const height = at ?? tip
  const totalSats = bitcoinIssuedSats(height), total = wholeOf(totalSats, 8)
  const time = at === null ? got.find(g => g.height === height && g.time)?.time ?? got.find(g => g.time)?.time ?? null : null
  const spread = at === null && got.length > 1 && got.some(g => g.height !== height) ? ` The sources reported heights ${got.map(g => `${g.height} (${g.host})`).join(' and ')}; the higher height was used.` : ''
  const lead = claim ? judge(claim, total, 0.005) : ''
  const stated = at === null ? '' : ` (as stated; the chain tip read was ${tip})`
  const answer = `${lead}${total} BTC is Bitcoin's issued supply at block height ${height}${stated}${time ? ` (block time ${time})` : ''}, computed in code from ${at === null ? 'the block height' : 'that block height'} and the block subsidy schedule (50 BTC per block, halving every 210,000 blocks).${spread} This schedule-based figure assumes every block subsidy was claimed, so coins actually in circulation can be slightly fewer (burned or unclaimed rewards are not subtracted).${note}`
  return answered(answer, {
    total_supply: total, symbol: 'BTC', name: 'Bitcoin', decimals: 8, chain: 'bitcoin', contract: null, block: height, block_time: time,
    total_supply_raw: totalSats.toString(), burn_balances: [], burned_total: null, burned_share_percent: null, confirmed_by: got.length
  }, `block ${height}${time ? ` (${time})` : ''}`, `Block height via ${got.map(g => g.host).join(' and ')}; issued supply computed from the block subsidy schedule (50 BTC per block at height 0, halving every 210,000 blocks)`)
}

// ---- Other native coins ----
const nowIso = () => new Date().toISOString()
async function postJsonText(url, body, timeout = 15000) {
  const res = await fetch(url, { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'pilot-miner/0.1' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout) })
  const raw = await res.text()
  if (!res.ok) throw new Error(`${new URL(url).host}: HTTP ${res.status}`)
  return raw
}
// A whole-token number (aggregator figure) as an integer string of base units.
function rawFromWhole(value, decimals) {
  let s = typeof value === 'number' ? String(value) : String(value ?? '').trim()
  if (/e/i.test(s)) s = Number(value).toFixed(Math.min(decimals, 20))
  const neg = s.startsWith('-'); if (neg) s = s.slice(1)
  let [whole, frac = ''] = s.split('.')
  if (!/^\d+$/.test(whole)) throw new SourceError('the supply figure is not a number')
  if (frac.length > decimals) frac = frac.slice(0, decimals)
  frac = frac.padEnd(decimals, '0')
  return BigInt(whole + (frac || '0')).toString()
}
const nativeFields = (coin, total, raw, extra) => ({
  total_supply: total, symbol: coin.symbol, name: coin.name, decimals: coin.decimals, chain: coin.chain, contract: null, block: null, block_time: null,
  total_supply_raw: raw, burn_balances: [], burned_total: null, burned_share_percent: null, confirmed_by: 1, ...extra
})

// CoinGecko (api.coingecko.com, keyless) reports market_data.total_supply for each coin. It is an
// aggregator's number, not an on-chain read, and the answer says so.
async function geckoSupply(coin, claim, note) {
  const url = `https://api.coingecko.com/api/v3/coins/${coin.gecko}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`
  const r = await getJson(url, { timeout: 12000, tries: 1 })
  if (!r) throw new SourceError(`CoinGecko returned no coin record for ${coin.gecko}`)
  if (r.symbol && String(r.symbol).toUpperCase() !== coin.symbol) throw new SourceError(`CoinGecko coin ${coin.gecko} is ${r.symbol}, not ${coin.symbol}`)
  const total = Number(r.market_data?.total_supply ?? r.total_supply)
  if (!Number.isFinite(total) || total <= 0) throw new SourceError(`CoinGecko returned no total_supply for ${coin.gecko}`)
  const reported = typeof r.market_data?.last_updated === 'string' && r.market_data.last_updated ? r.market_data.last_updated : null
  const totalRaw = rawFromWhole(total, coin.decimals)
  const lead = claim ? judge(claim, total, 0.005) : ''
  const name = r.name ? String(r.name) : coin.name
  const answer = `${lead}${total} ${coin.symbol} is the total supply of ${name} (${coin.symbol}) reported by CoinGecko, a market-data aggregator, as of ${reported ?? nowIso()}: its market_data.total_supply figure, which is not read from the chain and not computed from an issuance schedule.${note}`
  return answered(answer, nativeFields(coin, total, totalRaw, { name }), reported ?? nowIso(), `CoinGecko API ${url} market_data.total_supply (aggregator-reported total supply, not on-chain), read ${nowIso()}`)
}

// CoinGecko is the only market-data aggregator used: its API terms allow charging for products that incorporate the
// API, while CoinPaprika's FAQ limits commercial use to its own paid packages and redistribution to its Enterprise plan.
async function aggregatorSupply(coin, claim, note) {
  try { return await geckoSupply(coin, claim, note) } catch (e) { throw new SourceError(`no market-data aggregator could be read (${e?.message ?? String(e)})`) }
}

// Dogecoin: the Dogechain explorer's JSON API (no key, documented at dogechain.com/developers/api) reports the
// chain's total supply and block height directly. Its terms (dogechain.com/terms, section 3) allow use of the API
// and its data for any lawful personal or commercial purpose, including by programs, crawlers and AI agents.
// It is an explorer-reported on-chain supply figure, not a schedule estimate and not a market-data aggregator;
// CoinGecko is only a fallback if it cannot be read.
const DOGECHAIN_SUPPLY = 'https://dogechain.com/api/v3/supply'
async function dogecoinSupply(coin, claim, note) {
  try {
    const r = await getJson(DOGECHAIN_SUPPLY, { timeout: 10000, tries: 1 })
    const d = r?.data
    if (r?.status !== 'success' || !d) throw new Error('Dogechain returned no supply record')
    const supplyText = String(d.supply ?? '').trim()
    if (!/^\d+(?:\.\d+)?$/.test(supplyText)) throw new Error('Dogechain returned no numeric supply')
    const total = Number(supplyText)
    if (!Number.isFinite(total) || total <= 0) throw new Error('Dogechain returned an invalid supply figure')
    const height = Number(d.height)
    const totalRaw = rawFromWhole(supplyText, coin.decimals)
    const lead = claim ? judge(claim, total, 0.005) : ''
    const at = Number.isInteger(height) ? ` at block height ${height}` : ''
    const reward = d.per_block ? ` The API gives the current block reward as ${d.per_block} DOGE per block.` : ''
    const answer = `${lead}${total} ${coin.symbol} is the total supply of Dogecoin (DOGE)${at}, reported by the Dogechain block explorer API (dogechain.com/api/v3/supply): an explorer-reported on-chain supply figure from Dogecoin's actual block issuance, not a market-data aggregator's estimate and not a subsidy-schedule approximation.${reward}${note}`
    return answered(answer, nativeFields(coin, total, totalRaw, { block: Number.isInteger(height) ? height : null }), Number.isInteger(height) ? `block ${height}` : nowIso(), `Dogechain API ${DOGECHAIN_SUPPLY} (explorer-reported Dogecoin supply${at}), read ${nowIso()}`)
  } catch (e) {
    return aggregatorSupply(coin, claim, ` The Dogechain explorer API could not be read (${e?.message ?? 'failed'}), so this is the market-data aggregator figure instead of the explorer-reported supply.${note}`)
  }
}

// Solana: getSupply returns the total lamports in existence (circulating plus non-circulating) at one slot.
const SOLANA_RPC = 'https://api.mainnet-beta.solana.com'
async function solanaSupply(coin, claim, note) {
  let lastErr
  try {
    const raw = await postJsonText(SOLANA_RPC, { jsonrpc: '2.0', id: 1, method: 'getSupply', params: [{ excludeNonCirculatingAccountsList: true }] }, 20000)
    const j = JSON.parse(raw)
    if (j?.error) throw new Error(j.error.message ?? 'RPC error')
    const m = raw.match(/"total"\s*:\s*"?(\d+)"?/)
    if (!m) throw new Error('getSupply returned no total')
    const totalLamports = BigInt(m[1])
    const slot = Number(j?.result?.context?.slot), circ = raw.match(/"circulating"\s*:\s*"?(\d+)"?/)?.[1], non = raw.match(/"nonCirculating"\s*:\s*"?(\d+)"?/)?.[1]
    const total = wholeOf(totalLamports, 9), lead = claim ? judge(claim, total, 0.005) : ''
    const at = Number.isFinite(slot) ? ` at slot ${slot}` : ''
    const split = circ && non ? ` (${wholeOf(BigInt(circ), 9)} SOL circulating and ${wholeOf(BigInt(non), 9)} SOL non-circulating)` : ''
    const answer = `${lead}${total} SOL is the total supply of Solana (SOL), read on-chain by the Solana mainnet public JSON-RPC getSupply method${at}${split}: the sum of all lamports in existence. The only keyless source found for getSupply is api.mainnet-beta.solana.com, whose terms of use are not confirmed (PublicNode requires a personal token for getSupply and BlockVectra does not expose it publicly).${note}`
    return answered(answer, nativeFields(coin, total, totalLamports.toString(), { block: Number.isFinite(slot) ? slot : null }), Number.isFinite(slot) ? `slot ${slot}` : nowIso(), `Solana JSON-RPC getSupply via ${new URL(SOLANA_RPC).host}${at}, read ${nowIso()} (on-chain total lamports; source terms not confirmed)`)
  } catch (e) { lastErr = e }
  return aggregatorSupply(coin, claim, ` The Solana RPC endpoint could not be read (${lastErr?.message ?? 'failed'}), so this is the aggregator figure instead of the on-chain total.${note}`)
}

// SPL tokens on Solana: the mint account's own parsed data (getAccountInfo with jsonParsed) carries supply and
// decimals. PublicNode and BlockVectra, whose terms allow automated access, both answer it keyless and must agree.
// If neither answers, the Solana public RPC's getTokenSupply is tried and the reply says its terms are not confirmed.
const SOL_RPCS = ['https://solana-rpc.publicnode.com', 'https://api.blockvectra.com/v1/solana_mainnet/public']
async function solanaMint(url, mint) {
  const name = new URL(url).host
  const j = await getJson(url, { timeout: 12000, tries: 2, body: { jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [mint, { encoding: 'jsonParsed' }] } })
  if (j?.error) throw new SourceError(`${name}: ${j.error.message ?? 'RPC error'}`)
  const v = j?.result?.value, info = v?.data?.parsed?.info
  if (!v || v.data?.parsed?.type !== 'mint' || typeof info?.supply !== 'string' || !/^\d+$/.test(info.supply) || !Number.isInteger(info.decimals)) throw new SourceError(`${name}: ${mint} is not an SPL token mint account`)
  const slot = Number(j.result?.context?.slot)
  return { host: name, supply: BigInt(info.supply), decimals: info.decimals, slot: Number.isFinite(slot) ? slot : null }
}
async function solanaTokenSupply(address, entry, claim, note) {
  const settled = await Promise.allSettled(SOL_RPCS.map(u => solanaMint(u, address)))
  const good = settled.filter(r => r.status === 'fulfilled').map(r => r.value), faults = settled.filter(r => r.status === 'rejected').map(r => r.reason?.message ?? 'failed')
  let supply, decimals, slot, hosts, confirmed, extra = '', origin
  if (good.length) {
    const base = good.reduce((a, b) => (b.slot ?? 0) > (a.slot ?? 0) ? b : a, good[0])
    if (good.some(g => g.supply !== base.supply || g.decimals !== base.decimals)) throw new SourceError(`Solana mint providers disagree: ${good.map(g => `${g.host} supply ${g.supply} decimals ${g.decimals}`).join(' vs ')}`)
    ;({ supply, decimals, slot } = base); hosts = good.map(g => g.host); confirmed = good.length
    origin = `SPL mint getAccountInfo via ${hosts.join(' and ')} at Solana slot ${slot ?? 'unknown'}; mint and decimals read from the mint account`
  } else {
    const name = new URL(SOLANA_RPC).host
    try {
      const j = await getJson(SOLANA_RPC, { timeout: 12000, tries: 1, body: { jsonrpc: '2.0', id: 1, method: 'getTokenSupply', params: [address] } })
      const v = j?.result?.value
      if (j?.error || !v || typeof v.amount !== 'string' || !/^\d+$/.test(v.amount) || !Number.isInteger(v.decimals)) throw new Error(j?.error?.message ?? 'no token supply')
      supply = BigInt(v.amount); decimals = v.decimals; slot = Number(j.result?.context?.slot) || null; hosts = [name]; confirmed = 1
      extra = ` The two allowing providers could not be read (${faults.join('; ')}), so this figure is from the Solana public RPC (${name}), whose terms of use are not confirmed, and is not cross-checked.`
      origin = `SPL getTokenSupply via ${name} (terms not confirmed) at Solana slot ${slot ?? 'unknown'}`
    } catch (e) { throw new SourceError(`Solana mint providers: ${faults.join('; ')}; public RPC: ${e.message}`) }
  }
  const total = wholeOf(supply, decimals)
  if (total > 1e15) return unknown(`The total supply of ${address} on Solana is ${total}, above the 1000000000000000 token range this service reports.`, ['a total supply of at most 1000000000000000 tokens'])
  const symbol = entry?.symbol ?? null, name = entry?.name ?? null, label = symbol ?? 'tokens'
  const lead = claim ? judge(claim, total, 0.005) : ''
  const at = slot != null ? ` at slot ${slot}` : ''
  const meta = entry ? `, identified from the built-in SPL token list as ${name} (${symbol})` : ''
  const answer = `${lead}${total} ${label} is the total supply of ${name ? `${name} (${label}), ` : ''}SPL token mint ${address} on Solana${meta}, read by getAccountInfo() on the mint account${at}, scaled by its ${decimals} decimals (raw supply ${supply}). Burn-address balances are not checked for SPL tokens.${extra}${note}`
  return answered(answer, {
    total_supply: total, symbol, name, decimals, chain: 'solana', contract: address, block: slot, block_time: null,
    total_supply_raw: supply.toString(), burn_balances: [], burned_total: null, burned_share_percent: null, confirmed_by: confirmed
  }, slot != null ? `slot ${slot}` : nowIso(), `${origin}, read ${nowIso()}`)
}

// XRP: ledger.total_coins on the validated XRP Ledger, in drops, from two XRP Ledger mainnet clusters run by InFTF
// (xrpl.org public servers: xrplcluster.com and honeycluster.io). No source with terms that explicitly allow this
// use other than InFTF's clusters could be found; Ripple's s1.ripple.com was removed because its terms restrict
// commercial use and automated data gathering, and xrpl.org notes Ripple's public servers are not for sustained or
// business use.
const XRP_SERVERS = ['https://xrplcluster.com/', 'https://honeycluster.io/']
async function xrpSupply(coin, claim, note) {
  const req = { method: 'ledger', params: [{ ledger_index: 'validated', binary: false }] }
  const settled = await Promise.allSettled(XRP_SERVERS.map(async u => {
    const raw = await postJsonText(u, req, 12000)
    const j = JSON.parse(raw), l = j?.result?.ledger
    if (j?.result?.error || !l) throw new Error(j?.result?.error_message ?? j?.result?.error ?? 'no ledger')
    if (typeof l.total_coins !== 'string' || !/^\d+$/.test(l.total_coins) || !Number.isFinite(Number(l.ledger_index))) throw new Error('no validated ledger total_coins')
    return { host: new URL(u).host, drops: BigInt(l.total_coins), seq: Number(l.ledger_index), time: typeof l.close_time_iso === 'string' ? l.close_time_iso : null }
  }))
  const good = settled.filter(r => r.status === 'fulfilled').map(r => r.value), faults = settled.filter(r => r.status === 'rejected').map(r => r.reason?.message ?? 'failed')
  if (!good.length) return aggregatorSupply(coin, claim, ` The XRP Ledger servers could not be read (${faults.join('; ')}), so this is the aggregator figure instead of the on-chain total.${note}`)
  good.sort((a, b) => b.seq - a.seq)
  const top = good[0]
  // Ledgers close every few seconds and fees are burned, so two servers a ledger apart differ by a few drops only.
  const agree = good.filter(g => { const diff = g.drops > top.drops ? g.drops - top.drops : top.drops - g.drops; return diff * 1000000n <= top.drops })
  const total = wholeOf(top.drops, 6), lead = claim ? judge(claim, total, 0.005) : ''
  const at = `the validated ledger ${top.seq}${top.time ? ` (closed ${top.time})` : ''}`
  const answer = `${lead}${total} XRP is the total supply of XRP on the XRP Ledger, read on-chain from ledger.total_coins of ${at} via ${good.map(g => g.host).join(' and ')}: the number of XRP drops in existence (1000000 drops = 1 XRP).${note}`
  return answered(answer, nativeFields(coin, total, top.drops.toString(), { block: top.seq, block_time: top.time, confirmed_by: agree.length }), at, `XRPL ledger method (validated ledger total_coins) via ${good.map(g => g.host).join(' and ')}, read ${nowIso()} (on-chain total supply in drops)`)
}

// Cardano: Koios epoch totals give supply (issued from reserves) and reserves; together they are the 45 billion total.
const KOIOS_TOTALS = 'https://api.koios.rest/api/v1/totals?order=epoch_no.desc&limit=1'
async function cardanoSupply(coin, claim, note) {
  let lastErr
  try {
    const r = await getJson(KOIOS_TOTALS, { timeout: 15000, tries: 1 })
    const t = Array.isArray(r) ? r[0] : Array.isArray(r?.data) ? r.data[0] : null
    if (!t || !/^\d+$/.test(String(t.supply)) || !/^\d+$/.test(String(t.reserves))) throw new Error('Koios returned no epoch supply and reserves')
    const epoch = Number(t.epoch_no), issuedRaw = BigInt(t.supply), reservesRaw = BigInt(t.reserves), totalRaw = issuedRaw + reservesRaw
    const total = wholeOf(totalRaw, 6), issued = wholeOf(issuedRaw, 6), reserves = wholeOf(reservesRaw, 6), circ = /^\d+$/.test(String(t.circulation)) ? wholeOf(BigInt(t.circulation), 6) : null
    const lead = claim ? judge(claim, total, 0.005) : ''
    const answer = `${lead}${total} ADA is the total supply of Cardano (ADA): issued supply plus reserves (the fixed 45 billion maximum), from Koios epoch totals${Number.isFinite(epoch) ? ` at epoch ${epoch}` : ''} (on-chain epoch totals). Of this, ${issued} ADA has left reserves${circ != null ? ` (${circ} ADA circulating)` : ''} and ${reserves} ADA is still held in reserves.${note}`
    return answered(answer, nativeFields(coin, total, totalRaw.toString(), {}), Number.isFinite(epoch) ? `epoch ${epoch}` : nowIso(), `Koios API ${KOIOS_TOTALS} epoch${Number.isFinite(epoch) ? ` ${epoch}` : ''} supply + reserves, read ${nowIso()} (on-chain epoch totals)`)
  } catch (e) { lastErr = e }
  return aggregatorSupply(coin, claim, ` The Cardano epoch totals could not be read (${lastErr?.message ?? 'failed'}), so this is the aggregator figure instead of the epoch totals.${note}`)
}

// Litecoin: issued supply from block height and the subsidy schedule (50 LTC per block, halving every 840,000).
export function litecoinIssuedSats(height) {
  let total = 0n
  for (let epoch = 0; epoch < 64; epoch++) {
    const start = epoch * 840000, end = start + 840000 - 1
    if (height < start) break
    const reward = 5000000000n >> BigInt(epoch)
    if (reward === 0n) break
    total += BigInt(Math.min(height, end) - start + 1) * reward
  }
  return total
}
async function litecoinHeights() {
  const sources = [
    (async () => {
      const h = (await plainText('https://litecoinspace.org/api/blocks/tip/height', 12000)).trim()
      if (!/^\d+$/.test(h)) throw new Error('litecoinspace.org returned an unexpected height')
      return { host: 'litecoinspace.org', height: Number(h), time: null }
    })(),
    (async () => {
      // Blockchair's keyless Litecoin API: the newest block row carries the tip height and its UTC time.
      const b = await getJson('https://api.blockchair.com/litecoin/blocks?limit=1', { timeout: 12000, tries: 1 })
      const row = Array.isArray(b?.data) ? b.data[0] : null
      const height = Number(row?.id)
      if (!Number.isInteger(height) || height < 0) throw new Error('api.blockchair.com returned no height')
      const ms = typeof row?.time === 'string' && row.time ? Date.parse(row.time.replace(' ', 'T') + 'Z') : NaN
      return { host: 'api.blockchair.com', height, time: Number.isFinite(ms) ? new Date(ms).toISOString() : null }
    })()
  ]
  const settled = await Promise.allSettled(sources)
  const good = settled.filter(r => r.status === 'fulfilled').map(r => r.value), faults = settled.filter(r => r.status === 'rejected').map(r => r.reason?.message ?? 'failed')
  if (!good.length) throw new SourceError(`litecoinspace.org and api.blockchair.com: ${faults.join('; ')}`)
  return good
}
async function litecoinSupply(coin, claim, note, at = null) {
  let got
  try { got = await litecoinHeights() } catch (e) {
    if (at !== null) throw new SourceError(`the Litecoin block height sources could not be read (${e.message}), so the subsidy schedule cannot be evaluated at block ${at}`)
    return aggregatorSupply(coin, claim, ` The Litecoin block height sources could not be read (${e.message}), so this is the aggregator figure instead of the schedule-based one.${note}`)
  }
  const tip = got.toSorted((a, b) => b.height - a.height)[0].height
  if (at !== null && at > tip) return unknown(`Block ${at} does not exist yet on litecoin; the latest is ${tip}.`, [`litecoin reaching block ${at}`])
  const height = at ?? tip
  const totalSats = litecoinIssuedSats(height), total = wholeOf(totalSats, 8)
  const time = at === null ? got.find(g => g.height === height && g.time)?.time ?? got.find(g => g.time)?.time ?? null : null
  const spread = at === null && got.length > 1 && got.some(g => g.height !== height) ? ` The sources reported heights ${got.map(g => `${g.height} (${g.host})`).join(' and ')}; the higher height was used.` : ''
  const lead = claim ? judge(claim, total, 0.005) : ''
  const stated = at === null ? '' : ` (as stated; the chain tip read was ${tip})`
  const answer = `${lead}${total} LTC is Litecoin's issued supply at block height ${height}${stated}${time ? ` (block time ${time})` : ''}, computed in code from ${at === null ? 'the block height' : 'that block height'} and Litecoin's block subsidy schedule (50 LTC per block, halving every 840,000 blocks).${spread} This schedule-based figure assumes every block subsidy was claimed, so coins actually in circulation can be slightly fewer (burned or unclaimed rewards are not subtracted).${note}`
  return answered(answer, nativeFields(coin, total, totalSats.toString(), { block: height, block_time: time, confirmed_by: got.length }), `block ${height}${time ? ` (${time})` : ''}`, `Block height via ${got.map(g => g.host).join(' and ')}; issued supply computed from the block subsidy schedule (50 LTC per block at height 0, halving every 840,000 blocks), read ${nowIso()}`)
}

async function nativeSupply(coin, claim, note, circulating = false, at = null) {
  const n = `${note}${circulating ? ' The question asks for the circulating supply; the figure given here is the total supply, not a circulating-supply estimate.' : ''}`
  try {
    if (coin.method === 'bitcoin') return await bitcoinSupply(claim, n, at)
    if (coin.method === 'litecoin') return await litecoinSupply(coin, claim, n, at)
    if (coin.method === 'dogecoin') return await dogecoinSupply(coin, claim, n)
    if (coin.method === 'solana') return await solanaSupply(coin, claim, n)
    if (coin.method === 'xrpl') return await xrpSupply(coin, claim, n)
    if (coin.method === 'koios') return await cardanoSupply(coin, claim, n)
    return await aggregatorSupply(coin, claim, n)
  } catch (e) {
    if (e instanceof SourceError) return unknown(`The data source could not be read just now (${e.message}).`, [`a working public source for ${coin.name} (${coin.symbol}) supply`])
    throw e
  }
}

export const fields = ['total_supply', 'symbol', 'name', 'decimals', 'chain', 'contract', 'block', 'block_time', 'total_supply_raw', 'burn_balances', 'burned_total', 'burned_share_percent', 'confirmed_by']

const text = x => typeof x === 'number' && Number.isFinite(x) ? String(x) : typeof x === 'string' && x.trim() ? x.trim() : null

// A figure as written in the question, including billion, trillion and quadrillion (reader.mjs's numberInText stops at million).
const BIG_SCALE = { thousand: 1e3, k: 1e3, million: 1e6, mln: 1e6, mil: 1e6, mn: 1e6, m: 1e6, billion: 1e9, bn: 1e9, b: 1e9, trillion: 1e12, tn: 1e12, t: 1e12, quadrillion: 1e15 }
const BIG_RE = /(\d[\d.,]{0,30})\s{0,4}(thousand|million|mln|mil|mn|k|billion|bn|trillion|tn|quadrillion|[mbt])\b/gi
export function figureInText(figure, text) {
  const want = Math.abs(figure)
  for (const m of String(text).matchAll(BIG_RE)) {
    const n = Number(m[1].replace(/,(?=\d{3})/g, '').replace(',', '.')), mult = BIG_SCALE[m[2].toLowerCase()]
    if (Number.isFinite(n) && mult && Math.abs(n * mult - want) <= 1e-6 * Math.max(1, want)) return true
  }
  // Remove the scaled figures before the plain check, so "100 billion" does not count as the plain number 100.
  return numberInText(figure, String(text).replace(BIG_RE, ' '))
}
export function direct(b) {
  const token = text(b.token); if (!token) return null
  const query = text(b.query)
  return { topic: 'supply', token: token.length > 300 ? token.slice(0, 301) : token, chain: text(b.chain), block: text(b.block), circulating: false, claim: null, note: query && query !== token ? ' Only the token field was used here, not the question sent beside it.' : '' }
}

async function run({ topic, token, chain, block, circulating = false, claim, note = '' }) {
  if (topic === 'other') return invalid("This service reads a token's or native coin's total supply; the question is about something else.")
  const raw = String(token ?? '').trim()
  if (!raw) return unknown('No token was named.', ['the token symbol or contract address, and its chain'])
  const parsed = parseToken(raw, chain)
  if (parsed.fault) return parsed.fault
  const native = !parsed.address ? (findNative(parsed.symbol) ?? (!parsed.symbol && parsed.chain ? findNativeByChain(parsed.chain) : null)) : null
  if (native) {
    if (parsed.chain && !nativeAcceptsChain(native, parsed.chain)) return unknown(`${native.name} (${native.symbol}) is the native coin of ${native.chainLabel}; on ${parsed.chain} this service does not report a native ${native.symbol} supply${parsed.symbol ? `, and "${parsed.symbol}" is not one of its documented ERC-20 contracts there` : ''}.`, [`${native.symbol} on ${native.chainLabel}, or a listed ERC-20 contract on ${parsed.chain}`])
    let nativeBlock = null
    if (block !== null && block !== undefined && String(block).trim() !== '') {
      const n = blockNumber(String(block))
      if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) return invalid(`"${String(block).trim()}" is not a block number; give a whole number, zero or higher.`, ['a block number, zero or higher'])
      nativeBlock = n
      if (native.method !== 'bitcoin' && native.method !== 'litecoin') return unknown(`A stated block (${n}) is not supported for ${native.name} (${native.symbol}): only Bitcoin and Litecoin supply can be evaluated at a stated block height; the ${native.symbol} figure available is the latest one.`, [`no block number for ${native.name}, or Bitcoin or Litecoin at a stated block`])
    }
    return nativeSupply(native, claim, note, circulating, nativeBlock)
  }
  const res = await resolveToken(parsed)
  if (res.fault) return res.fault
  const chainName = res.chain, address = res.address, entry = res.entry
  if (chainName === 'solana') {
    if (block !== null && block !== undefined && String(block).trim() !== '') return invalid(`"${String(block).trim()}" is not used for SPL tokens: their supply is read from the mint account at the latest Solana slot, not at a stated block.`, ['no block number for a Solana SPL token'])
    try { return await solanaTokenSupply(address, entry, claim, note) } catch (e) {
      if (e instanceof SourceError) return unknown(`The data source could not be read just now (${e.message}).`, ['a working Solana SPL mint source'])
      throw e
    }
  }
  let blockNo = null
  if (block !== null && block !== undefined && String(block).trim() !== '') {
    const n = blockNumber(String(block))
    if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) return invalid(`"${String(block).trim()}" is not a block number; give a whole number, zero or higher.`, ['a block number, zero or higher'])
    blockNo = n
  }
  try {
    const tip = Number(await firstOk(chainName, 'eth_blockNumber', []))
    if (blockNo === null) blockNo = tip
    if (blockNo > tip) return unknown(`Block ${blockNo} does not exist yet on ${chainName}; the latest is ${tip}.`, [`${chainName} reaching block ${blockNo}`])
    const tag = '0x' + blockNo.toString(16), at = `at block ${blockNo}`
    const code = await firstOk(chainName, 'eth_getCode', [address, tag])
    if (code === '0x' || code == null) return unknown(`No contract code exists at ${address} on ${chainName} ${at}, so totalSupply() cannot be called there.`, [`a token contract at ${address} on ${chainName}`])
    const call = data => read(chainName, 'eth_call', [{ to: address, data }, tag])
    const [dRes, tRes, ...bRes] = await Promise.all([call(DEC), call(TOT), ...BURN.map(b => call(BAL + padded(b.address)))])
    if (typeof tRes.value !== 'bigint') return unknown(`The contract at ${address} on ${chainName} did not return a totalSupply() value ${at}.`, [`an ERC-20 totalSupply() at ${address} on ${chainName}`])
    if (typeof dRes.value !== 'bigint') return unknown(`The contract at ${address} on ${chainName} did not return decimals() ${at}, so its raw total supply cannot be put in whole tokens.`, [`an ERC-20 decimals() at ${address} on ${chainName}`])
    const decimals = Number(dRes.value)
    if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) return unknown(`The contract at ${address} returned an impossible decimals() value (${decimals}) ${at}.`, ['a valid ERC-20 decimals()'])
    const badBurn = bRes.findIndex(r => typeof r.value !== 'bigint')
    if (badBurn >= 0) return unknown(`The contract at ${address} on ${chainName} did not return balanceOf() for burn address ${BURN[badBurn].address} ${at}.`, [`an ERC-20 balanceOf() at ${address} on ${chainName}`])
    const totalRaw = tRes.value, total = wholeOf(totalRaw, decimals)
    if (total > 1e15) return unknown(`The total supply of ${address} on ${chainName} is ${total}, above the 1000000000000000 token range this service reports.`, ['a total supply of at most 1000000000000000 tokens'])
    const burns = BURN.map((b, i) => ({ ...b, raw: bRes[i].value, balance: wholeOf(bRes[i].value, decimals) }))
    const burnedRaw = burns.reduce((s, b) => s + b.raw, 0n), burnedTotal = wholeOf(burnedRaw, decimals)
    const share = totalRaw > 0n && burnedRaw > 0n ? Number(burnedRaw * 100n * 10n ** 6n / totalRaw) / 1e6 : 0
    const [symHex, nameHex, blockObj] = await Promise.all([
      firstOk(chainName, 'eth_call', [{ to: address, data: SYM }, tag]).catch(() => null),
      firstOk(chainName, 'eth_call', [{ to: address, data: NAME }, tag]).catch(() => null),
      firstOk(chainName, 'eth_getBlockByNumber', [tag, false]).catch(() => null)
    ])
    const symbol = decodeString(symHex) ?? entry?.symbol ?? null, name = decodeString(nameHex) ?? entry?.name ?? null
    const blockTime = blockObj?.timestamp ? new Date(Number(BigInt(blockObj.timestamp)) * 1000).toISOString() : null
    const label = symbol ?? 'tokens'
    const burnSentence = burnedRaw === 0n
      ? `Neither burn address holds any ${label}: ${BURN.map(b => `${b.address} has 0`).join(', ')}.`
      : `Burn addresses hold ${burnedTotal} ${label} (${burns.map(b => `${b.address}: ${b.balance}`).join('; ')})${totalRaw > 0n ? `, ${share === 0 ? 'less than 0.000001 percent' : `${share} percent`} of the total supply` : ''}.`
    const otherNote = res.alsoOn?.length ? ` ${label} is also documented on ${res.alsoOn.join(' and ')}; the ${chainName} contract was read.` : ''
    const rv = res.resolved
    const resolvedNote = rv
      ? ` "${rv.written}" is not in the built-in list: CoinGecko's public API lists it as ${rv.name} (${rv.symbol}) at contract ${address} on ${CHAINS[chainName].label}, and the contract's on-chain symbol() returned "${symbol}", confirming the ticker.${rv.others.length ? ` ${rv.others.length} other contract(s) with the same ticker on ${CHAINS[chainName].label} did not clearly lead by CoinGecko market-cap rank.` : ''}${rv.mismatched.length ? ` ${rv.mismatched.length} other CoinGecko candidate(s) failed the on-chain symbol() confirmation.` : ''}`
      : ''
    const singleNote = CHAINS[chainName].rpcs.length < 2 ? ` ${CHAINS[chainName].label} is read here from PublicNode only (no second allowed keyless provider was found), so the figure is not cross-checked.` : ''
    const decimalsNote = decimals === 0 ? 'it has no decimals' : `scaled by its ${decimals} decimals`
    const lead = circulating
      ? `Circulating supply cannot be determined from the chain alone: it depends on which addresses a project counts as locked, vested, held by its treasury or team, or bridged, and none of that is written on-chain. The on-chain total supply of ${name ? `${name} (${label}) ` : ''}at block ${blockNo} of ${chainName} is ${total} ${label}, read by totalSupply() of contract ${address}${blockTime ? ` (block time ${blockTime})` : ''}.${claim ? ' A stated circulating figure is not checked against the total supply.' : ''}`
      : `${claim ? judge(claim, total, 0.005) : ''}${total} ${label} is the total supply of ${name ? `${name} (${label}), ` : ''}contract ${address} on ${chainName}, read by totalSupply() ${at}${blockTime ? ` (${blockTime})` : ''}, ${decimalsNote}.`
    return answered(`${lead} ${burnSentence}${otherNote}${resolvedNote}${singleNote}${note}`, {
      total_supply: total, symbol, name, decimals, chain: chainName, contract: address, block: blockNo, block_time: blockTime,
      total_supply_raw: totalRaw.toString(), burn_balances: burns.map(b => ({ address: b.address, balance: b.balance, raw: b.raw.toString() })),
      burned_total: burnedTotal, burned_share_percent: share, confirmed_by: tRes.hosts.length
    }, blockTime ?? `block ${blockNo}`, `totalSupply() via ${tRes.hosts.join(' and ')} at ${chainName} block ${blockNo}; decimals and burn balances via the same providers; ${rv ? `ticker resolved via CoinGecko /coins/list${rv.others.length || rv.mismatched.length ? ' and /search' : ''} and confirmed by the contract's on-chain symbol()` : 'symbols resolved only through the built-in documented contract list'}`)
  } catch (e) {
    if (e instanceof SourceError) return unknown(`The data source could not be read just now (${e.message}).`, ['a working public JSON-RPC provider'])
    throw e
  }
}

export const supply = {
  effort: 'low',
  schema: S.obj({ topic: S.one('supply', 'other'), token: S.maybeText, chain: S.maybeText, block: S.maybeText, circulating: { type: 'boolean' }, claim: CLAIM }),
  guide: `Service: reads an ERC-20 token's on-chain total supply and the tokens held at burn addresses by contract call at a stated block on Ethereum, Polygon PoS, Arbitrum One, Base, OP Mainnet, BNB Smart Chain, Avalanche C-Chain, HyperEVM, Linea, Scroll, Mantle, Gnosis, Celo, Sonic, Berachain, Unichain or Cronos, reads an SPL token's on-chain total supply on Solana from its mint account, and reads the total supply of native coins: Bitcoin and Litecoin (issued supply from block height and the subsidy schedule), Solana and XRP (read on-chain), Cardano (epoch totals) and Dogecoin, BNB, Ethereum, Bitcoin Cash and other large native coins (total supply reported by a market-data aggregator, said as such).
- topic: "supply" if any part of the question asks for a token's total supply or circulating supply, asks to verify, confirm or check a stated supply figure, asks a yes/no question about whether a supply is above or below a figure, or asks how many tokens are burned or held at a burn address, in any wording or language, even if the token, chain or block is missing. "other" for anything else: price, market cap, trading volume, a wallet's balance, or a non-supply question.
- token: the token symbol, token name, contract address or native coin name as written ("USDC", "USDT", "Shiba Inu (SHIB)", "Shiba Inu", "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", "Dai", "Bitcoin", "BTC", "Dogecoin", "DOGE", "Litecoin", "LTC", "Solana", "SOL", "XRP", "BNB", "Cardano", "ADA"). Include words like "on Polygon" or "on Base" if they are written beside the symbol; otherwise just the symbol or address. A token name that contains a chain word is still a token name: "Wrapped Bitcoin (WBTC)" on Ethereum is token "Wrapped Bitcoin (WBTC)", chain "ethereum"; "Binance USD" and "Polygon" are token names, not chains. Keep an unlisted ticker as written with its EVM chain; code resolves it through CoinGecko by symbol only and asks for the contract address when two contracts share it. A contract address goes with its own chain. Null if none is given.
- chain: the network named apart from the token: "ethereum", "polygon", "arbitrum", "base", "optimism", "bnb", "avalanche", "hyperevm", "linea", "scroll", "mantle", "gnosis", "celo", "sonic", "berachain", "unichain", "cronos", "bitcoin", "solana", "xrp", "cardano", or another chain as written. For an SPL token on Solana (for example JUP, BONK, or a base58 mint address) write "solana". Empty/null if none is named. Do not write "bitcoin" for Wrapped Bitcoin or "polygon" for the Polygon token.
- block: the block number asked about, copied exactly as written ("19000000", "19,000,000", "19 million", "0x121eac0", "-5"). Do not convert it. A stated block is evaluated for Bitcoin and Litecoin (subsidy schedule at that height) and refused for other native coins. Null if no block is given; a date is not a block.
- circulating: true if the question asks for the circulating supply (as opposed to the total supply), otherwise false.
- claim: the stated supply figure in whole tokens to confirm or compare, written out in full as a plain number with no unit ("100 billion" is 100000000000, "1 million" is 1000000, "20 million" is 20000000). ${CLAIM_GUIDE} Leave it null for a figure of tokens at a burn address, a dollar value, a market cap, or a claim about circulating supply.`,
  check: (f, q) => {
    if (typeof q === 'string' && q.length > 20000) return `the question is too long (${q.length} characters; the limit is 20000)`
    if (f.token !== null && !inText(f.token, q)) {
      const words = fold(f.token).split(' ').filter(w => w.length > 1), qq = ` ${fold(q)} `
      if (!words.length || !words.every(w => qq.includes(` ${w} `))) {
        const p = parseToken(f.token, null)
        const nat = !p.fault ? (findNative(p.symbol) ?? (!p.symbol && p.chain ? findNativeByChain(p.chain) : null)) : null
        const qflat = ` ${fold(q)} `
        const said = nat && [nat.name, nat.symbol, ...(nat.aliases ?? [])].some(k => { const kf = fold(k); return kf && qflat.includes(` ${kf} `) })
        if (!said) return `token "${f.token}" is not in the question`
      }
    }
    if (f.chain !== null && f.chain !== '' && !inText(f.chain, q)) {
      // A native coin named by its own word implies its own chain ("ether (ETH)" names Ethereum).
      const p = f.token ? parseToken(f.token, null) : { fault: true }
      const nat = !p.fault && !p.address ? (findNative(p.symbol) ?? (!p.symbol && p.chain ? findNativeByChain(p.chain) : null)) : null
      if (!(nat && nativeAcceptsChain(nat, f.chain))) return `chain "${f.chain}" is not in the question`
    }
    if (f.block !== null) {
      const n = blockNumber(f.block)
      if (Number.isNaN(n) || !inText(f.block, q) && !numberInText(n, q)) return `block "${f.block}" is not in the question`
    }
    // A stated figure must appear with the same scale as written: 100 billion is 100000000000, not 100.
    if (f.claim && !figureInText(f.claim.figure, q)) return `${f.claim.figure} is not in the question as written (write billion as 1000000000, million as 1000000)`
    return null
  },
  key: f => {
    if (f.topic === 'other') return JSON.stringify(['other'])
    const p = f.token ? parseToken(f.token, null) : { fault: true }
    const chainField = f.chain && String(f.chain).trim() ? String(f.chain).trim() : null
    if (!p.fault && !p.address) {
      const nat = findNative(p.symbol) ?? (!p.symbol && p.chain ? findNativeByChain(p.chain) : null)
      if (nat && (!p.chain || nativeAcceptsChain(nat, p.chain)) && (!chainField || nativeAcceptsChain(nat, chainField))) return JSON.stringify([nat.symbol, nat.chain, f.block === null ? null : String(f.block).trim(), !!f.circulating, f.claim])
    }
    const chain = chainField ? canonicalChainWord(chainField) : !p.fault && p.chain ? canonicalChainWord(p.chain) : null
    const what = !p.fault && p.address ? (/^0x/i.test(p.address) ? p.address.toLowerCase() : p.address) : !p.fault && p.symbol ? (TOKEN_ALIASES[normName(p.symbol)] ?? p.symbol) : String(f.token ?? '').trim().toUpperCase()
    return JSON.stringify([what, chain, f.block === null ? null : String(f.block).trim(), !!f.circulating, f.claim])
  },
  run
}
