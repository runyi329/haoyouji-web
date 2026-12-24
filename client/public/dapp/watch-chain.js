/*
 * 观察钱包链上数据（浏览器端）。
 * 生产服务器位于国内无法直连 Etherscan，因此在已登录用户的浏览器中直接请求 Etherscan V2 多链接口，
 * 输出结构与 server/dapp-watch-address.ts 保持一致：基础 / 资产 / 特征 / 关系 / 风险 / 明细。
 */
(function () {
  var API_BASE = 'https://api.etherscan.io/v2/api';
  var KNOWN_LABELS = {
    '0xa0c68c638235ee32657e8f720a23cec1bfc77c77': 'Polygon 官方跨链桥',
    '0xe592427a0aece92de3edee1f18e0157c05861564': 'Uniswap V3 路由',
    '0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45': 'Uniswap Universal 路由',
    '0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad': 'Uniswap Universal 路由',
    '0xa5e0829caced8ffdd4de3c43696c57f7d7a678ff': 'QuickSwap 路由',
    '0x111111125421ca6dc452d289314280a0f8842a65': '1inch 聚合路由',
    '0x1111111254eeb25477b68fb85ed929f73a960582': '1inch 聚合路由',
    '0xdef1c0ded9bec7f1a1670819833240f027b25eff': '0x 聚合路由',
    '0x8894e0a0c962cb723c1976a4421c95949be2d4e3': '币安热钱包',
    '0xf89d7b9c864f589bbf53a82105107622b35eaa40': 'Bybit 热钱包',
    '0x5f65f7b609678448494de4c87521cdf6cef1e932': '币安热钱包',
    '0x021bb23a45e9fc824260435e670fc383b7b8cbbb': 'LayerZero',
    '0xaf54be5b6eec24d6bfacf1cce4eaf680a8239398': 'Stargate',
    '0x45f1a95a4d3f3836523f5c83673c797f4d4d263b': 'Stargate',
    '0x1231deb6f5749ef6ce6943a275a1d3e7486f4eae': 'LI.FI 跨链聚合',
    '0xc2132d05d31c914a87c6611c10748aeb04b58e8f': 'USDT 合约',
    '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359': 'USDC 合约',
    '0x2791bca1f2de4661ed88a30c99a7a9449aa84174': 'USDC 合约',
    '0x7ceb23fd6bc0add59e62ac25578270cff1b9f619': 'WETH 合约',
    '0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270': 'WMATIC/WPOL 合约',
    '0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270': 'WMATIC/WPOL 合约'
  };
  var DEX_METHODS = ['0x38ed1739', '0x7ff36ab5', '0x18cbafe5', '0xfb3bdb41', '0x5c11d795', '0x414bf389', '0xb858183f', '0x04e45aaf', '0x5023b4df', '0x24856bc3', '0x3593564c', '0x12aa3caf', '0x9871efa4', '0xd0e30db0', '0x5f575529', '0xb6f9de95', '0x0789ed87', '0xd9a20811'];
  var APPROVE_METHODS = ['0x095ea7b3', '0x39509351'];
  var STABLE_SYMBOLS = /^(USDT|USDC|DAI|USDB|USD|BUSD|TUSD)$/i;
  var cache = {};

  // 简单限流：最多 2 个并发，每次请求间隔至少 420ms（免费额度实测 3 次/秒）
  var active = 0;
  var queue = [];
  var lastStart = 0;
  function limited(task) {
    return new Promise(function (resolve, reject) {
      function run() {
        active += 1;
        var wait = Math.max(0, 420 - (Date.now() - lastStart));
        lastStart = Date.now() + wait;
        setTimeout(function () {
          task().then(resolve, reject).finally(function () {
            active -= 1;
            var next = queue.shift();
            if (next) next();
          });
        }, wait);
      }
      if (active >= 2) queue.push(run); else run();
    });
  }

  function request(apiKey, chainId, params, scalar) {
    var qs = Object.assign({ chainid: String(chainId) }, params, { apikey: apiKey });
    var url = API_BASE + '?' + Object.keys(qs).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(qs[k]); }).join('&');
    var key = url;
    if (cache[key] && Date.now() - cache[key].at < 90000) return Promise.resolve(cache[key].value);
    return limited(function () {
      return fetchWithRetry(url, 0).then(function (body) {
        var value;
        if (scalar) value = typeof body.result === 'string' ? body.result : '0';
        else if (body.status === '1' && Array.isArray(body.result)) value = body.result;
        else if (/No transactions|No records|No token|Query Timeout/i.test(String(body.message || ''))) value = [];
        else throw new Error('Etherscan: ' + (body.message || '查询失败'));
        cache[key] = { at: Date.now(), value: value };
        return value;
      });
    });
  }
  function fetchWithRetry(url, attempt) {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 25000) : null;
    return fetch(url, { cache: 'no-store', signal: controller ? controller.signal : undefined }).then(function (response) {
      if (!response.ok) throw new Error('Etherscan HTTP ' + response.status);
      return response.json();
    }).finally(function () { if (timer) clearTimeout(timer); }).catch(function (error) {
      if (attempt >= 4) throw error;
      return new Promise(function (resolve) { setTimeout(resolve, 1300 * (attempt + 1)); }).then(function () { return fetchWithRetry(url, attempt + 1); });
    });
  }

  function bigInt(raw) { try { return BigInt(raw || '0'); } catch (e) { return 0n; } }
  function formatUnits(raw, decimals) {
    var value = bigInt(raw);
    var base = 10n ** BigInt(decimals);
    var whole = value / base;
    var frac = value % base;
    var text = frac === 0n ? '' : '.' + frac.toString().padStart(decimals, '0').replace(/0+$/, '');
    return whole.toString() + text;
  }
  function shortAmount(text) {
    var n = Number(text);
    if (!isFinite(n) || n === 0) return text;
    if (Math.abs(n) >= 1e6) return n.toExponential(2);
    if (Math.abs(n) >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
    if (Math.abs(n) >= 1) return n.toLocaleString('en-US', { maximumFractionDigits: 4 });
    return n.toPrecision(4);
  }
  function labelFor(address) { return KNOWN_LABELS[String(address || '').toLowerCase()] || null; }
  function isFakeToken(chain, contract, symbol, name) {
    var lower = String(contract).toLowerCase();
    if (chain.stables[lower] || lower === chain.wrappedNative) return false;
    var text = (symbol || '') + ' ' + (name || '');
    if (/[^\x00-\x7F]/.test(text)) return true;
    if (STABLE_SYMBOLS.test(String(symbol || '').trim())) return true;
    return /https?:|\.com|\.io|\.xyz|www\.|visit|claim|airdrop|reward/i.test(text);
  }
  function tokenDisplayName(chain, contract, symbol, name) {
    var lower = String(contract).toLowerCase();
    if (chain.stables[lower]) return chain.stables[lower];
    if (lower === chain.wrappedNative) return 'W' + chain.native;
    return symbol;
  }
  function decimalsFor(chain, contract, symbol) {
    if (chain.stables[contract]) return symbol === 'DAI' || symbol === 'USDB' || (chain.key === 'bsc' && symbol === 'USDT') ? 18 : 6;
    return 6;
  }

  function chainActivity(apiKey, chain, address) {
    return Promise.all([
      request(apiKey, chain.chainId, { module: 'account', action: 'balance', address: address, tag: 'latest' }, true),
      request(apiKey, chain.chainId, { module: 'proxy', action: 'eth_getTransactionCount', address: address, tag: 'latest' }, true).catch(function () { return '0x0'; })
    ]).then(function (values) {
      var balanceText = formatUnits(values[0], 18);
      var txCount = Number(BigInt(values[1] || '0x0'));
      return {
        key: chain.key, chainId: chain.chainId, label: chain.label, native: chain.native, explorer: chain.explorer,
        balance: shortAmount(balanceText), rawBalance: balanceText, txCount: txCount,
        active: txCount > 0 || BigInt(values[0] || '0') > 0n
      };
    }).catch(function () { return null; });
  }

  function scanChains(context, address, onProgress, force) {
    address = String(address).toLowerCase();
    var cacheKey = 'scan:' + address;
    if (force) delete cache[cacheKey];
    if (cache[cacheKey] && Date.now() - cache[cacheKey].at < 90000) return Promise.resolve(cache[cacheKey].value);
    var done = 0;
    return Promise.all(context.chains.map(function (chain) {
      return chainActivity(context.apiKey, chain, address).then(function (item) {
        done += 1;
        if (onProgress) onProgress(done, context.chains.length);
        return item;
      });
    })).then(function (list) {
      var value = list.filter(Boolean);
      cache[cacheKey] = { at: Date.now(), value: value };
      return value;
    });
  }

  function buildProfile(context, chain, address, force) {
    address = String(address).toLowerCase();
    var apiKey = context.apiKey;
    var cacheKey = 'profile:' + chain.chainId + ':' + address;
    if (force) { Object.keys(cache).forEach(function (k) { if (k.indexOf('profile:' + chain.chainId) === 0) delete cache[k]; }); }
    if (cache[cacheKey] && Date.now() - cache[cacheKey].at < 90000) return Promise.resolve(cache[cacheKey].value);
    return Promise.all([
      request(apiKey, chain.chainId, { module: 'account', action: 'balance', address: address, tag: 'latest' }, true),
      request(apiKey, chain.chainId, { module: 'proxy', action: 'eth_getTransactionCount', address: address, tag: 'latest' }, true).catch(function () { return '0x0'; }),
      request(apiKey, chain.chainId, { module: 'account', action: 'txlist', address: address, startblock: '0', endblock: '99999999', sort: 'asc' }),
      request(apiKey, chain.chainId, { module: 'account', action: 'tokentx', address: address, startblock: '0', endblock: '99999999', sort: 'asc' }),
      request(apiKey, chain.chainId, { module: 'account', action: 'txlistinternal', address: address, startblock: '0', endblock: '99999999', sort: 'asc' }).catch(function () { return []; })
    ]).then(function (res) {
      var stables = [];
      return Promise.all(Object.keys(chain.stables).map(function (contract) {
        var symbol = chain.stables[contract];
        return request(apiKey, chain.chainId, { module: 'account', action: 'tokenbalance', contractaddress: contract, address: address, tag: 'latest' }, true).catch(function () { return '0'; }).then(function (raw) {
          stables.push({ symbol: symbol, contract: contract, amount: shortAmount(formatUnits(raw, decimalsFor(chain, contract, symbol))) });
        });
      })).then(function () { return finish(res, stables); });
    });

    function finish(res, stables) {
      var balanceHex = res[0]; var nonceHex = res[1]; var txList = res[2]; var tokenTx = res[3]; var internalTx = res[4];
      var now = Date.now();
      var nativeBalance = shortAmount(formatUnits(balanceHex, 18));
      var nonce = Number(BigInt(nonceHex || '0x0'));
      var failed = txList.filter(function (tx) { return tx.receipt_status === '0'; }).length;
      var gasSpentWei = 0n;
      txList.forEach(function (tx) {
        if (tx.from.toLowerCase() === address && tx.receipt_status !== '0') gasSpentWei += bigInt(tx.gasUsed) * bigInt(tx.gasPrice);
      });
      var firstTs = txList.length ? Number(txList[0].timeStamp) : null;
      var lastTs = txList.length ? Number(txList[txList.length - 1].timeStamp) : null;
      var activeDays = new Set(txList.map(function (tx) { return Math.floor(Number(tx.timeStamp) / 86400); })).size;
      var outTxs = txList.filter(function (tx) { return tx.from.toLowerCase() === address; });
      var inTxs = txList.filter(function (tx) { return tx.to && tx.to.toLowerCase() === address; });
      var dexSwaps = txList.filter(function (tx) { return DEX_METHODS.indexOf(String(tx.methodId || '').toLowerCase()) >= 0 || String(labelFor(tx.to) || '').indexOf('路由') >= 0; }).length;
      var contractsTouched = new Set(txList.filter(function (tx) { return tx.input && tx.input !== '0x'; }).map(function (tx) { return tx.to.toLowerCase(); })).size;

      var relations = {};
      txList.forEach(function (tx) {
        var outgoing = tx.from.toLowerCase() === address;
        var other = (outgoing ? tx.to : tx.from).toLowerCase();
        if (!other) return;
        var entry = relations[other] || (relations[other] = { address: other, label: labelFor(other), count: 0, sent: 0n, received: 0n, lastTime: 0 });
        entry.count += 1;
        entry.lastTime = Math.max(entry.lastTime, Number(tx.timeStamp));
        if (outgoing) entry.sent += bigInt(tx.value); else entry.received += bigInt(tx.value);
      });
      var relationList = Object.keys(relations).map(function (k) { return relations[k]; }).sort(function (a, b) { return b.count - a.count; }).slice(0, 10).map(function (item) {
        return { address: item.address, label: item.label, count: item.count, sent: shortAmount(formatUnits(item.sent, 18)), received: shortAmount(formatUnits(item.received, 18)), lastTime: item.lastTime };
      });

      var tokens = {};
      tokenTx.forEach(function (tx) {
        var contract = tx.contractAddress.toLowerCase();
        var entry = tokens[contract] || (tokens[contract] = {
          symbol: tx.tokenSymbol, name: tx.tokenName, contract: contract, decimals: Number(tx.tokenDecimal || 18), net: 0n, out: 0n, lastTime: 0,
          spam: isFakeToken(chain, contract, tx.tokenSymbol, tx.tokenName)
        });
        var value = bigInt(tx.value);
        entry.lastTime = Math.max(entry.lastTime, Number(tx.timeStamp));
        if (tx.to.toLowerCase() === address) entry.net += value; else entry.net -= value;
        if (tx.from.toLowerCase() === address) entry.out += value;
      });
      var allTokens = Object.keys(tokens).map(function (k) { return tokens[k]; });
      var heldTokens = allTokens.filter(function (token) { return token.net > 0n; }).sort(function (a, b) {
        if (a.spam !== b.spam) return a.spam ? 1 : -1;
        return b.lastTime - a.lastTime;
      }).slice(0, 30).map(function (token) {
        return { symbol: tokenDisplayName(chain, token.contract, token.symbol, token.name), name: token.name, contract: token.contract, amount: shortAmount(formatUnits(token.net, token.decimals)), spam: token.spam };
      });
      var spamTokens = allTokens.filter(function (token) { return token.spam && token.net > 0n && token.out === 0n; });

      var approvals = {};
      outTxs.forEach(function (tx) {
        var method = String(tx.methodId || '').toLowerCase();
        if (APPROVE_METHODS.indexOf(method) < 0 || tx.input.length < 138) return;
        var spender = '0x' + tx.input.slice(34, 74);
        var amount = bigInt('0x' + tx.input.slice(74, 138));
        var item = {
          token: labelFor(tx.to) || tokenDisplayName(chain, tx.to, '代币', ''), tokenContract: tx.to.toLowerCase(), spender: spender, spenderLabel: labelFor(spender),
          amount: shortAmount(formatUnits(amount, 18)), unlimited: amount >= (2n ** 255n), time: Number(tx.timeStamp), hash: tx.hash
        };
        var prev = approvals[tx.to.toLowerCase() + ':' + spender];
        if (!prev || prev.time <= item.time) approvals[tx.to.toLowerCase() + ':' + spender] = item;
      });
      var activeApprovals = Object.keys(approvals).map(function (k) { return approvals[k]; }).sort(function (a, b) { return b.time - a.time; }).slice(0, 30);

      var risks = [];
      var unlimited = activeApprovals.filter(function (item) { return item.unlimited; });
      var unknownUnlimited = unlimited.filter(function (item) { return !item.spenderLabel; });
      if (unlimited.length) {
        risks.push({
          level: unknownUnlimited.length ? 'high' : 'medium',
          title: '存在 ' + unlimited.length + ' 个无限额度授权',
          detail: unknownUnlimited.length ? '其中 ' + unknownUnlimited.length + ' 个授权给了未标注合约，合约若有漏洞可能被转走代币' : '授权对象均为常见 DEX 路由，风险相对较低，建议不用时撤销授权'
        });
      }
      if (spamTokens.length) {
        risks.push({ level: 'medium', title: '收到 ' + spamTokens.length + ' 个疑似垃圾/钓鱼空投代币', detail: '此类代币多为钓鱼诱饵，不要兑换、不要授权，也不要点击其网站' });
      }
      var outToWallet = outTxs.filter(function (tx) { return !tx.input || tx.input === '0x'; });
      var maxBurst = 0;
      for (var i = 0; i < outToWallet.length; i += 1) {
        var start = Number(outToWallet[i].timeStamp); var set = {};
        for (var j = i; j < outToWallet.length && Number(outToWallet[j].timeStamp) - start <= 3600; j += 1) set[outToWallet[j].to.toLowerCase()] = 1;
        maxBurst = Math.max(maxBurst, Object.keys(set).length);
      }
      if (maxBurst >= 10) risks.push({ level: 'high', title: '曾在 1 小时内向 ' + maxBurst + ' 个地址转出资金', detail: '符合拆分转移、洗币或跑路前的典型特征，需重点关注' });
      var dormancyGap = 0; var dormancyOut = 0n;
      for (var k = 1; k < outTxs.length; k += 1) {
        var gap = Number(outTxs[k].timeStamp) - Number(outTxs[k - 1].timeStamp);
        if (gap > dormancyGap && gap >= 30 * 86400 && bigInt(outTxs[k].value) > 0n) { dormancyGap = gap; dormancyOut = bigInt(outTxs[k].value); }
      }
      if (dormancyGap > 0) risks.push({ level: 'medium', title: '休眠 ' + Math.round(dormancyGap / 86400) + ' 天后再次转出资金', detail: '休眠结束后转出约 ' + shortAmount(formatUnits(dormancyOut, 18)) + ' ' + chain.native });
      if (firstTs && now - firstTs * 1000 < 30 * 86400) risks.push({ level: 'medium', title: '新钱包', detail: '创建时间不足 30 天，历史信用记录较少' });
      if (!risks.length) risks.push({ level: 'low', title: '暂未发现明显风险', detail: '未发现无限授权、垃圾空投或异常集中转出，但不代表绝对安全' });

      var spamSet = {};
      spamTokens.forEach(function (token) { spamSet[token.contract] = 1; });
      var activity = [];
      txList.forEach(function (tx) {
        var outgoing = tx.from.toLowerCase() === address;
        activity.push({ time: Number(tx.timeStamp), hash: tx.hash, direction: outgoing ? 'out' : 'in', kind: 'native', symbol: chain.native, amount: shortAmount(formatUnits(tx.value, 18)), counterparty: (outgoing ? tx.to : tx.from).toLowerCase(), counterpartyLabel: labelFor(outgoing ? tx.to : tx.from), success: tx.receipt_status !== '0', method: tx.methodId || '0x' });
      });
      tokenTx.forEach(function (tx) {
        var outgoing = tx.from.toLowerCase() === address;
        var contract = tx.contractAddress.toLowerCase();
        activity.push({ time: Number(tx.timeStamp), hash: tx.hash, direction: outgoing ? 'out' : 'in', kind: 'token', symbol: tokenDisplayName(chain, contract, tx.tokenSymbol, tx.tokenName), amount: shortAmount(formatUnits(tx.value, Number(tx.tokenDecimal || 18))), counterparty: (outgoing ? tx.to : tx.from).toLowerCase(), counterpartyLabel: labelFor(outgoing ? tx.to : tx.from), success: true, method: 'token', spam: Boolean(spamSet[contract] || (tokens[contract] && tokens[contract].spam)) });
      });
      internalTx.forEach(function (tx) {
        if (!tx.value || bigInt(tx.value) === 0n || !tx.from || !tx.to) return;
        var outgoing = tx.from.toLowerCase() === address;
        if (!outgoing && tx.to.toLowerCase() !== address) return;
        activity.push({ time: Number(tx.timeStamp), hash: tx.hash, direction: outgoing ? 'out' : 'in', kind: 'internal', symbol: chain.native, amount: shortAmount(formatUnits(tx.value, 18)), counterparty: (outgoing ? tx.to : tx.from).toLowerCase(), counterpartyLabel: labelFor(outgoing ? tx.to : tx.from), success: true, method: 'internal' });
      });
      activity.sort(function (a, b) { return b.time - a.time; });

      // 近 30 天余额推算：以当前余额为终点，按转账流水逐日倒推（主币 + 稳定币，稳定币按 1 U 计）
      var HIST_DAYS = 30;
      var today = Math.floor(now / 86400000);
      var firstDay = today - HIST_DAYS + 1;
      var flows = {};
      function addFlow(ts, kind, delta) {
        var d = Math.floor(ts / 86.4);
        if (d < firstDay || d > today) return;
        var f = flows[d] || (flows[d] = { n: 0, s: 0 });
        f[kind] += delta;
      }
      txList.forEach(function (tx) {
        if (tx.receipt_status === '0') return;
        var ts = Number(tx.timeStamp) / 1000;
        var value = Number(formatUnits(tx.value, 18)) || 0;
        if (tx.from.toLowerCase() === address) {
          var gas = (Number(formatUnits(bigInt(tx.gasUsed) * bigInt(tx.gasPrice), 18)) || 0);
          addFlow(ts, 'n', -value - gas);
        } else if (tx.to && tx.to.toLowerCase() === address) addFlow(ts, 'n', value);
      });
      internalTx.forEach(function (tx) {
        if (!tx.value || !tx.from || !tx.to) return;
        var value = Number(formatUnits(tx.value, 18)) || 0;
        var ts = Number(tx.timeStamp) / 1000;
        if (tx.from.toLowerCase() === address) addFlow(ts, 'n', -value);
        else if (tx.to.toLowerCase() === address) addFlow(ts, 'n', value);
      });
      tokenTx.forEach(function (tx) {
        var contract = tx.contractAddress.toLowerCase();
        if (!chain.stables[contract]) return;
        var value = Number(formatUnits(tx.value, Number(tx.tokenDecimal || 6))) || 0;
        var ts = Number(tx.timeStamp) / 1000;
        if (tx.to.toLowerCase() === address) addFlow(ts, 's', value); else addFlow(ts, 's', -value);
      });
      var stableNow = 0;
      stables.forEach(function (item) { stableNow += Number(String(item.amount).replace(/,/g, '')) || 0; });
      var nativeNow = Number(String(nativeBalance).replace(/,/g, '')) || 0;
      var histNative = nativeNow, histStable = stableNow; var lastGap = 0;
      var history = [{ date: dayKey(today), native: nativeNow, stable: stableNow }];
      for (var hd = today; hd > firstDay; hd -= 1) {
        var flow = flows[hd];
        if (flow) { histNative -= flow.n; histStable -= flow.s; }
        if (histNative < 0 || histStable < 0) lastGap = history.length;
        history.unshift({ date: dayKey(hd - 1), native: Math.max(0, histNative), stable: Math.max(0, histStable) });
      }
      var historyPartial = lastGap > 0;
      if (historyPartial) history = history.slice(lastGap);
      function dayKey(d) {
        var t = new Date(d * 86400000 + 8 * 3600000);
        return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0') + '-' + String(t.getUTCDate()).padStart(2, '0');
      }

      var platform = context.platform || { boundAccounts: 0, bookAccounts: 0, labels: [] };
      var profile = {
        chain: { key: chain.key, chainId: chain.chainId, label: chain.label, native: chain.native, explorer: chain.explorer, wrappedNative: chain.wrappedNative || null, stables: chain.stables },
        basics: {
          address: address, nativeBalance: nativeBalance, nonce: nonce, txCount: txList.length, failedTxCount: failed,
          firstTxTime: firstTs, lastActiveTime: lastTs, walletAgeDays: firstTs ? Math.floor((now / 1000 - firstTs) / 86400) : 0,
          gasSpent: shortAmount(formatUnits(gasSpentWei, 18)), platform: platform
        },
        assets: { native: { symbol: chain.native, amount: nativeBalance }, stables: stables.sort(function (a, b) { return a.symbol.localeCompare(b.symbol); }), tokens: heldTokens, tokenTransferCount: tokenTx.length },
        behavior: {
          outTxCount: outTxs.length, inTxCount: inTxs.length, activeDays: activeDays,
          avgTxPerActiveDay: activeDays ? Number((txList.length / activeDays).toFixed(1)) : 0,
          dexSwapCount: dexSwaps, contractsTouched: contractsTouched, uniqueCounterparties: Object.keys(relations).length,
          failedRate: txList.length ? Number(((failed / txList.length) * 100).toFixed(1)) : 0,
          profile: dexSwaps > txList.length * 0.3 ? '高频交易者' : txList.length > 50 ? '活跃链上用户' : txList.length > 0 ? '低频用户' : '无链上记录'
        },
        relations: relationList,
        risk: { items: risks, approvals: activeApprovals },
        activity: activity.slice(0, 60),
        history: history, historyPartial: historyPartial,
        generatedAt: now
      };
      cache[cacheKey] = { at: now, value: profile };
      return profile;
    }
  }

  // 和 BR 钱包一样：直连公共 RPC 一次批量读主币 + 稳定币余额，毫秒级
  function quickBalance(chain, address) {
    if (!chain.rpc) return Promise.reject(new Error('no rpc'));
    var addr = String(address).toLowerCase();
    var contracts = Object.keys(chain.stables);
    var calls = [{ jsonrpc: '2.0', id: 1, method: 'eth_getBalance', params: [addr, 'latest'] }];
    contracts.forEach(function (contract, i) {
      calls.push({ jsonrpc: '2.0', id: i + 2, method: 'eth_call', params: [{ to: contract, data: '0x70a08231' + addr.slice(2).padStart(64, '0') }, 'latest'] });
      calls.push({ jsonrpc: '2.0', id: 100 + i, method: 'eth_call', params: [{ to: contract, data: '0x313ce567' }, 'latest'] });
    });
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 9000) : null;
    return fetch(chain.rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(calls), signal: controller ? controller.signal : undefined, cache: 'no-store' })
      .then(function (response) { if (!response.ok) throw new Error('RPC HTTP ' + response.status); return response.json(); })
      .finally(function () { if (timer) clearTimeout(timer); })
      .then(function (list) {
        var byId = {};
        (Array.isArray(list) ? list : [list]).forEach(function (item) { if (item && item.id) byId[item.id] = item.result; });
        var stables = [];
        contracts.forEach(function (contract, i) {
          var symbol = chain.stables[contract];
          var raw = byId[i + 2] || '0x0';
          var dec = Number(byId[100 + i]);
          if (!Number.isInteger(dec) || dec < 0 || dec > 36) dec = decimalsFor(chain, contract, symbol);
          stables.push({ symbol: symbol, contract: contract, amount: Number(formatUnits(raw, dec)) || 0 });
        });
        return { chainKey: chain.key, chainId: chain.chainId, label: chain.label, nativeSymbol: chain.native, native: Number(formatUnits(byId[1] || '0x0', 18)) || 0, stables: stables };
      });
  }
  function quickScan(context, address) {
    return Promise.all((context.chains || []).filter(function (chain) { return chain.rpc; }).map(function (chain) {
      return quickBalance(chain, address).catch(function () { return null; });
    })).then(function (list) { return list.filter(Boolean); });
  }
  window.MaidongWatch = { scanChains: scanChains, buildProfile: buildProfile, quickBalance: quickBalance, quickScan: quickScan };
})();
