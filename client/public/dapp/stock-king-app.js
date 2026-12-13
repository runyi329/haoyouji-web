/* 链上股王 · 测试版 1.0 */
(function () {
  'use strict';

  var CONTRACT_ADDRESS = '0x3c0339f6759E91990B8d4E74b55DF79C110694Bd';
  var USDT_ADDRESS = '0x55d398326f99059fF775485246999027B3197955';
  var BSC_CHAIN_ID = 56;
  var ABI = window.STOCK_KING_ABI || [];
  var USDT_ABI = [
    'function balanceOf(address) view returns (uint256)',
    'function allowance(address,address) view returns (uint256)',
    'function approve(address,uint256) returns (bool)'
  ];
  var STATUS = {
    1: { label: '充值中', className: 'funding' },
    2: { label: '待激活', className: 'funded' },
    3: { label: '进行中', className: 'active' },
    4: { label: '待分配', className: 'ended' },
    5: { label: '已分配', className: 'settled' },
    6: { label: '已退款', className: 'refunded' }
  };
  var MAX_ROUNDS = 30;

  var deps = null;
  var initialized = false;
  var readProvider = null;
  var readContract = null;
  var arbiterAddress = '';
  var rounds = [];
  var selectedId = 0;
  var busy = false;
  var loading = false;
  var messageTimer = null;
  var profiles = Object.create(null);
  var profilesReady = false;
  var metaReady = false;
  var connectingWallet = false;
  var walletDirectory = [];
  var walletDirectoryStatus = 'idle';
  var walletDirectoryError = '';
  var walletMenuLists = { buyer: [], seller: [] };
  var activeWalletSide = '';
  var activeWalletIndex = -1;
  var appWallet = '';
  var appWalletPickerOpen = false;
  var APP_WALLET_STORAGE_KEY = 'dapp.stockking.appWallet.v1';

  function $(id) {
    return document.getElementById(id);
  }

  function state() {
    return deps.getState();
  }

  function account() {
    return state().account || '';
  }

  function viewAccount() {
    return appWallet || account();
  }

  function normalizeAddress(value) {
    try {
      return deps.ethers.getAddress(String(value));
    } catch (error) {
      return '';
    }
  }

  function appWalletReady() {
    var current = state();
    return Boolean(appWallet && current.account && current.signer && lower(current.account) === lower(appWallet));
  }

  function appWalletMismatch() {
    return Boolean(appWallet && account() && lower(account()) !== lower(appWallet));
  }

  function appWalletIsKnown(address) {
    var key = lower(address);
    if (!key) return false;
    if (!state().bindingsLoaded || state().bindingsAuth === false) return true;
    return Boolean(state().bindings && typeof state().bindings.has === 'function' && state().bindings.has(key));
  }

  function validateAppWallet() {
    if (!appWallet || !state().bindingsLoaded || state().bindingsAuth === false) return false;
    if (appWalletIsKnown(appWallet)) return false;
    appWallet = '';
    saveAppWallet('');
    appWalletPickerOpen = true;
    renderAppWallet();
    showMessage('本应用关联的钱包已不在全局钱包中，请重新选择。', 'error');
    return true;
  }

  function loadStoredAppWallet() {
    try {
      var stored = normalizeAddress(localStorage.getItem(APP_WALLET_STORAGE_KEY) || '');
      if (stored) appWallet = stored;
    } catch (error) {
      /* localStorage 不可用时只保留当前会话 */
    }
  }

  function saveAppWallet(address) {
    try {
      if (address) localStorage.setItem(APP_WALLET_STORAGE_KEY, address);
      else localStorage.removeItem(APP_WALLET_STORAGE_KEY);
    } catch (error) {
      /* localStorage 不可用时只保留当前会话 */
    }
  }

  function isSignedIn() {
    return appWalletReady();
  }

  function lower(value) {
    return String(value || '').toLowerCase();
  }

  function isBsc() {
    return Number(state().chainId) === BSC_CHAIN_ID;
  }

  function short(value) {
    return deps.shortAddress ? deps.shortAddress(value) : String(value || '').slice(0, 6) + '…' + String(value || '').slice(-4);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function profileFor(address) {
    return address ? profiles[lower(address)] || null : null;
  }

  function partyLabel(address) {
    var profile = profileFor(address);
    if (profile && profile.name) {
      var label = profile.label ? '<span class="sk-party-label">' + escapeHtml(profile.label) + '</span>' : '';
      return '<span class="sk-party-name">' + escapeHtml(profile.name) + '</span>' + label + '<span class="sk-party-address">' + escapeHtml(short(address)) + '</span>';
    }
    var addressText = '<span class="sk-party-address">' + escapeHtml(short(address)) + '</span>';
    return profilesReady ? '<span class="sk-party-unbound">未关联账号</span>' + addressText : addressText;
  }

  function metaLabel(address) {
    var profile = profileFor(address);
    if (profile && profile.name) return profile.name + (profile.label ? ' · ' + profile.label : '') + ' · ' + short(address);
    return short(address) + (profilesReady ? '（未关联账号）' : '');
  }

  function getReadProvider() {
    if (!readProvider) readProvider = new deps.ethers.JsonRpcProvider('https://bsc-dataseed1.binance.org/');
    return readProvider;
  }

  function read() {
    if (!readContract) readContract = new deps.ethers.Contract(CONTRACT_ADDRESS, ABI, getReadProvider());
    return readContract;
  }

  function requireAppWallet() {
    var current = state();
    if (!appWallet) throw new Error('请先选择本应用钱包');
    if (!current.account || !current.signer) throw new Error('请先连接本应用钱包');
    if (lower(current.account) !== lower(appWallet)) {
      throw new Error('当前全局钱包与本应用钱包不一致，请先切换回 ' + short(appWallet));
    }
    return current;
  }

  function write() {
    var current = requireAppWallet();
    if (Number(current.chainId) !== BSC_CHAIN_ID) throw new Error('当前钱包不在 BSC，已阻止交易。');
    return new deps.ethers.Contract(CONTRACT_ADDRESS, ABI, current.signer);
  }

  async function ensureBsc() {
    if (!deps.ensureBsc) throw new Error('请先在钱包中切换到 BSC 主网');
    await deps.ensureBsc();
    if (!isBsc()) throw new Error('钱包尚未切换到 BSC，已阻止交易。');
  }

  function friendly(error) {
    if (deps.friendlyError) {
      try { return deps.friendlyError(error); } catch (ignored) { /* fall through */ }
    }
    if (error && error.code === 4001) return '你在钱包中取消了操作';
    return (error && (error.shortMessage || error.reason || error.message)) || '操作失败';
  }

  function amount(value) {
    var text = deps.ethers.formatUnits(value, 18);
    var number = Number(text);
    if (!Number.isFinite(number)) return text;
    if (number === 0) return '0';
    if (number > 0 && number < 0.01) return number.toFixed(4);
    return number.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
  }

  function amountInput(value) {
    var text = deps.ethers.formatUnits(value, 18);
    return text.indexOf('.') >= 0 ? text.replace(/\.?0+$/, '') : text;
  }

  function timeText(timestamp) {
    var value = Number(timestamp);
    if (!value) return '—';
    return new Date(value * 1000).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
  }

  function isArbiter() {
    return Boolean(isSignedIn() && arbiterAddress && lower(appWallet) === lower(arbiterAddress));
  }

  function isArbiterView() {
    return Boolean(isSignedIn() && arbiterAddress && lower(appWallet) === lower(arbiterAddress));
  }

  function applyRoleCopy() {
    var arb = isArbiterView();
    if ($('sk-tagline')) $('sk-tagline').textContent = arb ? '单人仲裁 · 双边 USDT 保证金 · 只做结算' : '双方 USDT 保证金 · 链上托管 · 结算后到账';
    if ($('sk-my-title')) $('sk-my-title').textContent = arb ? '我的状态' : '我的轮次';
    if ($('sk-my-note')) $('sk-my-note').textContent = arb ? '连接钱包后查看角色、保证金和可提现余额。' : '查看你参与的轮次、保证金和可提现余额。';
    if ($('sk-contract-arbiter-row')) $('sk-contract-arbiter-row').classList.toggle('hidden', !arb);
  }

  function statusInfo(status) {
    return STATUS[status] || { label: '未知', className: 'refunded' };
  }

  function canRefundLocal(round) {
    var now = Math.floor(Date.now() / 1000);
    if (round.status === 1) return now > Number(round.fundingDeadline);
    if (round.status === 2) return now > Number(round.fundedAt) + Number(round.activationWindow);
    if (round.status === 4) return now > Number(round.endedAt) + Number(round.settlementWindow);
    if (round.status === 3) return now > Number(round.activatedAt) + Number(round.maxDuration) + Number(round.settlementWindow);
    return false;
  }

  function showMessage(text, kind) {
    var element = $('sk-global-message');
    if (!element) return;
    element.className = 'sk-message' + (kind ? ' ' + kind : '');
    element.textContent = text;
    element.classList.remove('hidden');
    if (messageTimer) clearTimeout(messageTimer);
    messageTimer = setTimeout(function () {
      element.classList.add('hidden');
    }, 7000);
  }

  function showOnly(view) {
    var list = $('app-list-view');
    var oldDetail = $('app-detail-contracts');
    var detail = $('stock-king-app-view');
    var contract = $('stock-king-contract-view');
    if (list) list.classList.toggle('hidden', view !== 'apps');
    if (oldDetail) oldDetail.classList.add('hidden');
    if (detail) detail.classList.toggle('hidden', view !== 'detail');
    if (contract) contract.classList.toggle('hidden', view !== 'contract');
    if (view === 'apps' && deps.setAppView) deps.setAppView('');
  }

  function close() {
    var detail = $('stock-king-app-view');
    var contract = $('stock-king-contract-view');
    if (detail) detail.classList.add('hidden');
    if (contract) contract.classList.add('hidden');
    appWalletPickerOpen = false;
  }

  function showApps() {
    if (!initialized) {
      close();
      return;
    }
    appWalletPickerOpen = false;
    showOnly('apps');
  }

  function openDetail() {
    showOnly('detail');
    refreshMeta().catch(function () { /* ignore */ });
  }

  function openContract() {
    loadStoredAppWallet();
    if (appWallet && state().bindingsLoaded && !appWalletIsKnown(appWallet)) {
      appWallet = '';
      saveAppWallet('');
      showMessage('本应用引用的钱包已不在全局钱包中，请重新关联。', 'error');
    }
    appWalletPickerOpen = !appWallet;
    showOnly('contract');
    applyRoleCopy();
    renderAppWallet();
    loadWalletDirectory(true).then(function () {
      renderAppWallet();
      applyRoleCopy();
    }).catch(function () { /* 目录读取失败时保留手动输入 */ });
    refresh();
  }

  async function resolveProfiles(addresses) {
    var unique = Object.create(null);
    (addresses || []).forEach(function (address) {
      var value = String(address || '').trim();
      if (!value || !deps.ethers.isAddress(value)) return;
      unique[lower(value)] = value;
    });
    var list = Object.keys(unique).slice(0, 100);
    if (!list.length) return false;
    try {
      var response = await fetch('/api/dapp/wallet-bindings/lookup?addresses=' + list.map(encodeURIComponent).join(','), {
        method: 'GET',
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json' }
      });
      if (!response.ok) {
        profilesReady = false;
        return false;
      }
      var data = await response.json();
      var next = Object.create(null);
      (Array.isArray(data.profiles) ? data.profiles : []).forEach(function (profile) {
        if (!profile || !profile.address || !profile.name) return;
        next[lower(profile.address)] = { name: String(profile.name), label: String(profile.label || '').trim() };
      });
      profiles = next;
      profilesReady = true;
      return true;
    } catch (error) {
      profilesReady = false;
      return false;
    }
  }

  function walletChainLabel(chainId) {
    if (Number(chainId) === 56) return 'BSC';
    if (Number(chainId) === 1) return 'Ethereum';
    if (Number(chainId) === 8217) return 'Kaia';
    return chainId ? 'Chain ' + chainId : '未知网络';
  }

  function walletDisplayName(wallet) {
    return wallet.name || wallet.username || wallet.label || short(wallet.address);
  }

  function walletForAddress(address) {
    var key = lower(address);
    if (!key) return null;
    for (var i = 0; i < walletDirectory.length; i += 1) {
      if (lower(walletDirectory[i].address) === key) return walletDirectory[i];
    }
    return null;
  }

  function walletMetaText(wallet) {
    var parts = [];
    if (wallet.username && wallet.username !== wallet.name) parts.push('@' + wallet.username);
    if (wallet.label) parts.push(wallet.label);
    parts.push(short(wallet.address));
    return parts.join(' · ');
  }

  function appWalletName(address) {
    var wallet = walletForAddress(address);
    if (wallet) return walletDisplayName(wallet);
    var profile = profileFor(address);
    if (profile && profile.name) return profile.name;
    return '签名钱包';
  }

  function appWalletEntries() {
    var list = [];
    var seen = Object.create(null);
    function add(address, authorized) {
      var normalized = normalizeAddress(address);
      if (!normalized) return;
      var key = lower(normalized);
      if (seen[key]) return;
      seen[key] = true;
      var wallet = walletForAddress(normalized);
      var chainId = wallet && wallet.chainId ? Number(wallet.chainId) : (lower(account()) === key ? Number(state().chainId) : 0);
      var connected = lower(account()) === key;
      list.push({
        address: normalized,
        name: appWalletName(normalized),
        chainId: chainId,
        authorized: Boolean(authorized || connected),
        connected: connected,
        current: lower(appWallet) === key
      });
    }
    if (appWallet) add(appWallet, lower(account()) === lower(appWallet));
    if (state().bindingsLoaded && state().bindings) {
      state().bindings.forEach(function (binding) {
        if (binding && binding.address) add(binding.address, false);
      });
    }
    return list;
  }

  function renderAppWalletOptions() {
    var host = $('sk-app-wallet-options');
    if (!host) return;
    var entries = appWalletEntries();
    if (!entries.length) {
      host.innerHTML = '<div class="sk-wallet-menu-empty">'
        + (state().bindingsLoaded
          ? '还没有全局已关联并验证的钱包，请先在钱包管理里关联。'
          : '正在读取全局已关联钱包…')
        + '</div>';
      return;
    }
    host.innerHTML = entries.map(function (entry) {
      var status = entry.current ? '本应用' : (entry.connected ? '当前全局' : (entry.authorized ? '已连接' : '未连接'));
      var tone = entry.current ? 'current' : (entry.authorized ? 'online' : 'offline');
      var detail = short(entry.address) + (entry.chainId ? ' · ' + walletChainLabel(entry.chainId) : '') + (entry.authorized ? '' : ' · 需重新授权');
      return '<button type="button" class="sk-app-wallet-option' + (entry.current ? ' is-current' : '') + '" data-app-wallet="' + escapeHtml(entry.address) + '">'
        + '<span class="sk-app-wallet-option-main"><strong>' + escapeHtml(entry.name) + '</strong><span>' + escapeHtml(detail) + '</span></span>'
        + '<span class="sk-app-wallet-option-status ' + tone + '">' + status + '</span>'
        + '</button>';
    }).join('');
  }

  function renderAppWallet() {
    var bar = $('sk-app-wallet');
    if (!bar) return;
    var selected = appWallet;
    var active = account();
    var ready = isSignedIn();
    var mismatch = appWalletMismatch();
    var nameEl = $('sk-app-wallet-name');
    var metaEl = $('sk-app-wallet-meta');
    var button = $('sk-app-wallet-change');
    var picker = $('sk-app-wallet-picker');
    if (nameEl) nameEl.textContent = selected ? appWalletName(selected) : '未选择';
    if (metaEl) {
      var meta = '独立关联，不跟随全局钱包切换';
      if (selected) {
        meta = short(selected);
        if (!state().bindingsLoaded) meta += ' · 正在读取全局钱包';
        else if (!appWalletIsKnown(selected)) meta += ' · 不在全局已关联钱包';
        else if (!active) meta += ' · 已断开，需重新连接';
        else if (mismatch) meta += ' · 当前全局 ' + short(active);
        else if (!isBsc()) meta += ' · 当前不在 BSC';
        else meta += ' · 本应用只使用此钱包';
      }
      metaEl.textContent = meta;
    }
    bar.classList.toggle('is-ready', ready);
    bar.classList.toggle('is-warn', Boolean(selected) && !ready);
    if (button) button.textContent = appWalletPickerOpen ? '收起选择' : (selected ? '更换钱包' : '选择钱包');
    if (picker) picker.classList.toggle('hidden', !appWalletPickerOpen);
    if (appWalletPickerOpen) renderAppWalletOptions();
  }

  function toggleAppWalletPicker(force) {
    appWalletPickerOpen = typeof force === 'boolean' ? force : !appWalletPickerOpen;
    renderAppWallet();
  }

  async function chooseAppWallet(address) {
    var target = normalizeAddress(address);
    if (!target) return;
    if (!state().bindingsLoaded) {
      showMessage('正在读取全局已关联钱包，请稍后再试。', 'error');
      return;
    }
    if (!appWalletIsKnown(target)) {
      showMessage('这个钱包不在全局已关联钱包中，请先在钱包管理里关联。', 'error');
      return;
    }
    appWallet = target;
    saveAppWallet(target);
    appWalletPickerOpen = false;
    renderAppWallet();
    await refresh();
    showMessage(
      lower(account()) === lower(target)
        ? '本应用已关联 ' + short(target) + '。'
        : '本应用已关联 ' + short(target) + '；当前全局签名钱包不同，签名前请切换到应用钱包。',
      lower(account()) === lower(target) ? 'success' : ''
    );
  }

  function handleAppWalletPick(event) {
    var button = event.target.closest('[data-app-wallet]');
    if (!button) return;
    event.stopPropagation();
    chooseAppWallet(button.getAttribute('data-app-wallet'));
  }

  async function handleAppConnectClick() {
    if (appWallet && state().bindingsLoaded && !appWalletIsKnown(appWallet)) {
      appWallet = '';
      saveAppWallet('');
      appWalletPickerOpen = true;
      renderAppWallet();
      await refreshWallet();
      return;
    }
    if (appWallet && appWalletMismatch()) {
      try {
        if (!deps.switchWallet) throw new Error('当前环境不支持切换签名钱包');
        await deps.switchWallet(appWallet);
      } catch (error) {
        showMessage(friendly(error), 'error');
      }
      if (lower(account()) === lower(appWallet)) {
        renderAppWallet();
        await refresh();
      } else {
        showMessage('请在钱包中切换到 ' + short(appWallet) + ' 后重试。', 'error');
      }
      return;
    }
    if (appWallet && !account()) {
      try {
        if (deps.switchWallet) await deps.switchWallet(appWallet);
      } catch (error) {
        showMessage(friendly(error), 'error');
      }
      if (lower(account()) === lower(appWallet)) {
        renderAppWallet();
        await refresh();
      } else {
        showMessage('请在钱包中连接 ' + short(appWallet) + ' 后重试。', 'error');
      }
      return;
    }
    if (!appWallet) {
      if (!account()) {
        await connectWallet();
      }
      appWalletPickerOpen = true;
      renderAppWallet();
      await refreshWallet();
      return;
    }
    await connectWallet();
    appWalletPickerOpen = false;
    renderAppWallet();
    await refresh();
  }

  function setWalletDirectoryStatus(text, isError) {
    var element = $('sk-wallet-directory-status');
    if (!element) return;
    element.textContent = text;
    element.classList.toggle('sk-directory-error', Boolean(isError));
  }

  async function loadWalletDirectory(force) {
    if (walletDirectoryStatus === 'loading') return;
    if (walletDirectoryStatus === 'ready' && !force) return;
    walletDirectoryStatus = 'loading';
    walletDirectoryError = '';
    setWalletDirectoryStatus('正在读取已关联钱包目录…', false);
    try {
      var response = await fetch('/api/dapp/wallet-bindings/directory', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json' }
      });
      if (response.status === 403) {
        walletDirectoryStatus = 'forbidden';
        walletDirectoryError = '当前账号没有查看已关联钱包目录的权限，可直接输入 0x 地址。';
        setWalletDirectoryStatus(walletDirectoryError, true);
        if (activeWalletSide) renderWalletMenu(activeWalletSide);
        return;
      }
      if (!response.ok) throw new Error('HTTP ' + response.status);
      var data = await response.json();
      var seen = Object.create(null);
      var list = [];
      (Array.isArray(data.wallets) ? data.wallets : []).forEach(function (wallet) {
        if (!wallet || !deps.ethers.isAddress(wallet.address)) return;
        var key = lower(wallet.address);
        if (seen[key]) return;
        seen[key] = true;
        list.push({
          address: deps.ethers.getAddress(wallet.address),
          chainId: Number(wallet.chainId) || 0,
          label: String(wallet.label || '').trim(),
          name: String(wallet.name || '').trim(),
          username: String(wallet.username || '').trim()
        });
      });
      walletDirectory = list;
      walletDirectoryStatus = 'ready';
      setWalletDirectoryStatus(
        list.length
          ? '已读取 ' + list.length + ' 个已关联钱包，可按脉动用户名、备注名或地址筛选。'
          : '还没有已关联钱包，可直接输入 0x 地址。',
        false
      );
      if (activeWalletSide) renderWalletMenu(activeWalletSide);
    } catch (error) {
      walletDirectoryStatus = 'error';
      walletDirectoryError = '读取已关联钱包目录失败，可直接输入 0x 地址。';
      setWalletDirectoryStatus(walletDirectoryError, true);
      if (activeWalletSide) renderWalletMenu(activeWalletSide);
    }
  }

  function walletMatches(wallet, query) {
    var value = lower(query).trim().replace(/^@+/, '');
    if (!value) return true;
    return [wallet.name, wallet.username, wallet.label, wallet.address].some(function (part) {
      return lower(part).indexOf(value) >= 0;
    });
  }

  function filteredWallets(side) {
    var input = $('sk-' + side);
    var other = $(side === 'buyer' ? 'sk-seller' : 'sk-buyer');
    if (!input) return [];
    var query = input.value.trim();
    if (deps.ethers.isAddress(query)) query = '';
    var exclude = other && deps.ethers.isAddress(other.value.trim()) ? lower(other.value.trim()) : '';
    var list = walletDirectory.filter(function (wallet) {
      if (exclude && lower(wallet.address) === exclude) return false;
      return walletMatches(wallet, query);
    });
    if (query) {
      var normalized = lower(query);
      list.sort(function (a, b) {
        var aStarts = [a.name, a.username, a.label].some(function (part) { return lower(part).indexOf(normalized) === 0; }) ? 0 : 1;
        var bStarts = [b.name, b.username, b.label].some(function (part) { return lower(part).indexOf(normalized) === 0; }) ? 0 : 1;
        return aStarts - bStarts;
      });
    }
    return list.slice(0, 40);
  }

  function renderWalletMenu(side) {
    var input = $('sk-' + side);
    var menu = $('sk-' + side + '-menu');
    if (!input || !menu) return;
    activeWalletSide = side;
    var html = '';
    if (walletDirectoryStatus === 'loading' || walletDirectoryStatus === 'idle') {
      html = '<div class="sk-wallet-menu-empty">正在读取已关联钱包目录…</div>';
      walletMenuLists[side] = [];
    } else if (walletDirectoryStatus === 'forbidden' || walletDirectoryStatus === 'error') {
      html = '<div class="sk-wallet-menu-empty">' + escapeHtml(walletDirectoryError) + '</div>';
      walletMenuLists[side] = [];
    } else {
      var list = filteredWallets(side);
      walletMenuLists[side] = list;
      if (!list.length) {
        html = '<div class="sk-wallet-menu-empty">没有匹配的已关联钱包，可直接输入 0x 地址。</div>';
      } else {
        list.forEach(function (wallet, index) {
          html += '<button type="button" role="option" class="sk-wallet-option' + (index === activeWalletIndex ? ' is-active' : '') + '" data-wallet-index="' + index + '">'
            + '<span class="sk-wallet-option-main">'
            + '<span class="sk-wallet-option-name">' + escapeHtml(walletDisplayName(wallet)) + '</span>'
            + '<span class="sk-wallet-option-meta">' + escapeHtml(walletMetaText(wallet)) + '</span>'
            + '</span>'
            + '<span class="sk-wallet-option-tag">' + escapeHtml(walletChainLabel(wallet.chainId)) + '</span>'
            + '</button>';
        });
      }
    }
    menu.innerHTML = html;
    menu.classList.remove('hidden');
    input.setAttribute('aria-expanded', 'true');
  }

  function closeWalletMenus() {
    ['buyer', 'seller'].forEach(function (side) {
      var menu = $('sk-' + side + '-menu');
      var input = $('sk-' + side);
      if (menu) menu.classList.add('hidden');
      if (input) input.setAttribute('aria-expanded', 'false');
    });
    activeWalletSide = '';
    activeWalletIndex = -1;
  }

  function clearWalletPick(side) {
    var input = $('sk-' + side);
    var picked = $('sk-' + side + '-picked');
    if (input) delete input.dataset.walletSelected;
    if (picked) {
      picked.textContent = '';
      picked.classList.add('hidden');
    }
  }

  function selectWallet(side, wallet) {
    if (!wallet) return;
    var input = $('sk-' + side);
    var other = $(side === 'buyer' ? 'sk-seller' : 'sk-buyer');
    if (!input) return;
    if (other && deps.ethers.isAddress(other.value.trim()) && lower(other.value.trim()) === lower(wallet.address)) {
      showMessage('买家和卖家不能选择同一个钱包。', 'error');
      return;
    }
    input.value = wallet.address;
    input.dataset.walletSelected = wallet.address;
    var picked = $('sk-' + side + '-picked');
    if (picked) {
      var chainText = walletChainLabel(wallet.chainId);
      if (wallet.chainId && Number(wallet.chainId) !== BSC_CHAIN_ID) {
        chainText += '（不是 BSC，请确认对方有 BSC USDT）';
      }
      picked.textContent = '已选：' + walletDisplayName(wallet) + ' · ' + walletMetaText(wallet) + ' · ' + chainText;
      picked.classList.remove('hidden');
    }
    closeWalletMenus();
  }

  function openWalletMenu(side) {
    activeWalletIndex = -1;
    renderWalletMenu(side);
    loadWalletDirectory(false).catch(function () { /* 状态已在上层处理 */ });
  }

  function moveWalletActive(side, step) {
    var list = walletMenuLists[side] || [];
    if (!list.length) return;
    activeWalletIndex = (activeWalletIndex + step + list.length) % list.length;
    renderWalletMenu(side);
    var menu = $('sk-' + side + '-menu');
    var active = menu ? menu.querySelector('.sk-wallet-option.is-active') : null;
    if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
  }

  function walletKeydown(event, side) {
    if (event.key === 'Escape') {
      closeWalletMenus();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (activeWalletSide !== side) {
        activeWalletIndex = -1;
        openWalletMenu(side);
        if (walletDirectoryStatus !== 'ready') return;
      }
      moveWalletActive(side, event.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if (event.key === 'Enter' && activeWalletSide === side && activeWalletIndex >= 0) {
      var list = walletMenuLists[side] || [];
      if (list[activeWalletIndex]) {
        event.preventDefault();
        selectWallet(side, list[activeWalletIndex]);
      }
    }
  }

  function bindWalletCombos() {
    ['buyer', 'seller'].forEach(function (side) {
      var input = $('sk-' + side);
      var menu = $('sk-' + side + '-menu');
      if (!input || !menu) return;
      input.addEventListener('focus', function () { openWalletMenu(side); });
      input.addEventListener('click', function () { openWalletMenu(side); });
      input.addEventListener('input', function () {
        clearWalletPick(side);
        activeWalletIndex = -1;
        openWalletMenu(side);
      });
      input.addEventListener('keydown', function (event) { walletKeydown(event, side); });
      menu.addEventListener('click', function (event) {
        var button = event.target && event.target.closest ? event.target.closest('[data-wallet-index]') : null;
        if (!button) return;
        var index = Number(button.getAttribute('data-wallet-index'));
        var list = walletMenuLists[side] || [];
        if (list[index]) selectWallet(side, list[index]);
      });
    });
    document.addEventListener('click', function (event) {
      if (event.target && event.target.closest && event.target.closest('.sk-wallet-combo')) return;
      closeWalletMenus();
    });
  }

  function renderMetaText() {
    var arbiterText = metaLabel(arbiterAddress);
    var contractText = short(CONTRACT_ADDRESS);
    if ($('sk-detail-arbiter')) $('sk-detail-arbiter').textContent = arbiterText;
    if ($('sk-detail-contract')) $('sk-detail-contract').textContent = contractText;
    if ($('sk-contract-address')) $('sk-contract-address').textContent = contractText;
    if ($('sk-contract-arbiter')) $('sk-contract-arbiter').textContent = arbiterText;
  }

  async function refreshMeta() {
    if (!ABI.length) return;
    try {
      arbiterAddress = await read().arbiter();
      metaReady = true;
      renderMetaText();
      applyRoleCopy();
      if ($('sk-arbiter-panel')) $('sk-arbiter-panel').classList.toggle('hidden', !isArbiter());
      await refreshWallet();
    } catch (error) {
      showMessage('读取合约参数失败：' + friendly(error), 'error');
    }
  }

  async function readRound(id) {
    var raw = await read().rounds(id);
    return {
      id: id,
      buyer: raw[0],
      seller: raw[1],
      buyerTarget: raw[2],
      sellerTarget: raw[3],
      buyerDeposit: raw[4],
      sellerDeposit: raw[5],
      fundingDeadline: raw[6],
      activationWindow: raw[7],
      maxDuration: raw[8],
      settlementWindow: raw[9],
      fundedAt: raw[10],
      activatedAt: raw[11],
      endedAt: raw[12],
      status: Number(raw[13])
    };
  }

  function roundTimeLabel(round) {
    if (round.status === 1) return '充值截止 ' + timeText(round.fundingDeadline);
    if (round.status === 2) return '等待激活，窗口至 ' + timeText(Number(round.fundedAt) + Number(round.activationWindow));
    if (round.status === 3) return '进行中，默认结束 ' + timeText(Number(round.activatedAt) + Number(round.maxDuration));
    if (round.status === 4) return '待分配，窗口至 ' + timeText(Number(round.endedAt) + Number(round.settlementWindow));
    return '已结束';
  }

  function renderList() {
    var container = $('sk-round-list');
    if (!container) return;
    if (!rounds.length) {
      container.innerHTML = '<div class="sk-empty">还没有轮次。轮次创建后，买家、卖家会在这里充值。</div>';
      return;
    }
    container.innerHTML = rounds.map(function (round) {
      var info = statusInfo(round.status);
      return '<button type="button" class="sk-round-item' + (round.id === selectedId ? ' selected' : '') + '" data-round-id="' + round.id + '">' +
        '<div class="sk-round-top"><span class="sk-round-id">轮次 #' + round.id + '</span><span class="sk-status ' + info.className + '">' + info.label + '</span></div>' +
        '<div class="sk-round-addresses">买家 ' + partyLabel(round.buyer) + ' · 卖家 ' + partyLabel(round.seller) + '</div>' +
        '<div class="sk-round-amounts">买家 ' + amount(round.buyerDeposit) + ' / ' + amount(round.buyerTarget) + ' USDT · 卖家 ' + amount(round.sellerDeposit) + ' / ' + amount(round.sellerTarget) + ' USDT</div>' +
        '<div class="sk-round-time">' + roundTimeLabel(round) + '</div>' +
        '</button>';
    }).join('');
    container.querySelectorAll('[data-round-id]').forEach(function (button) {
      button.addEventListener('click', function () {
        selectedId = Number(button.getAttribute('data-round-id'));
        renderList();
        renderDetail(selectedId);
      });
    });
  }

  function detailItem(label, value) {
    return '<div class="sk-detail-item"><span>' + label + '</span><strong>' + value + '</strong></div>';
  }

  function renderDetail(id) {
    var container = $('sk-round-detail');
    var round = rounds.find(function (item) { return item.id === id; });
    if (!container) return;
    if (!round) {
      container.classList.add('hidden');
      return;
    }

    var info = statusInfo(round.status);
    var viewing = isSignedIn() ? appWallet : '';
    var isBuyer = Boolean(viewing) && lower(viewing) === lower(round.buyer);
    var isSeller = Boolean(viewing) && lower(viewing) === lower(round.seller);
    var isParty = isBuyer || isSeller;
    var isArb = isArbiterView();
    var role = !viewing
      ? '未连接本应用签名钱包'
      : (isArb ? '你是本轮仲裁者' : (isBuyer ? '你是本轮买家' : (isSeller ? '你是本轮卖家' : '当前钱包不是本轮参与方')));
    var total = round.buyerDeposit + round.sellerDeposit;
    var transactReady = isSignedIn() && isBsc();

    var html = '<div class="sk-detail-head"><div><h3>轮次 #' + round.id + '</h3><p class="sk-note">' + role + '</p></div><span class="sk-status ' + info.className + '">' + info.label + '</span></div>';
    html += '<div class="sk-detail-grid">' +
      detailItem('买家', partyLabel(round.buyer)) +
      detailItem('卖家', partyLabel(round.seller)) +
      detailItem('买家保证金', amount(round.buyerDeposit) + ' / ' + amount(round.buyerTarget)) +
      detailItem('卖家保证金', amount(round.sellerDeposit) + ' / ' + amount(round.sellerTarget)) +
      detailItem('资金池', amount(total) + ' USDT') +
      detailItem('充值截止', timeText(round.fundingDeadline)) +
      detailItem('激活时间', timeText(round.activatedAt)) +
      detailItem('结束时间', timeText(round.endedAt)) +
      '</div>';

    if (round.status === 1) {
      if (isParty) {
        var remaining = isBuyer ? round.buyerTarget - round.buyerDeposit : round.sellerTarget - round.sellerDeposit;
        var fundingNote = !isSignedIn()
          ? '当前是只读查看，连接签名钱包后才能充值。'
          : (!isBsc() ? '当前钱包不在 BSC，充值按钮已禁用。请先在钱包中切换到 BNB Smart Chain。' : '充值前需要先在钱包确认 USDT 授权。');
        html += '<div class="sk-action-box"><h4>充值保证金</h4><p>当前钱包是' + (isBuyer ? '买家' : '卖家') + '，还需 ' + amount(remaining) + ' USDT。' + fundingNote + '</p>' +
          '<div class="sk-inline"><input id="sk-deposit-amount" class="sk-input" inputmode="decimal" value="' + amountInput(remaining) + '" /><button id="sk-deposit-btn" class="sk-btn sk-btn-primary" type="button" data-requires-bsc="true"' + (transactReady ? '' : ' disabled') + '>授权并充值</button></div></div>';
      } else if (isArb) {
        html += '<div class="sk-action-box"><h4>等待双方充值</h4><p>双方都达到目标后，状态会变成待激活。到期未存够，可以退款。</p></div>';
      } else {
        html += '<div class="sk-action-box"><h4>等待参与方充值</h4><p>当前钱包不是这一轮的买家或卖家。</p></div>';
      }
    } else if (round.status === 2) {
      if (isArb) {
        html += '<div class="sk-action-box"><h4>激活轮次</h4><p>激活后开始计时。超过激活窗口未激活，任何人可以退款。</p><button id="sk-activate-btn" class="sk-btn sk-btn-primary" type="button" data-requires-bsc="true"' + (transactReady ? '' : ' disabled') + '>激活开始</button></div>';
      } else {
        html += '<div class="sk-action-box"><h4>等待激活</h4><p>双方保证金已存够，激活后这一轮才开始。</p></div>';
      }
    } else if (round.status === 3) {
      var timeoutReady = Math.floor(Date.now() / 1000) >= Number(round.activatedAt) + Number(round.maxDuration);
      html += '<div class="sk-action-box"><h4>进行中</h4><p>' + (isArb ? '仲裁者可以随时结束；' : '') + '到期后任何人可以结束。结束只是停止这一轮，还需要在结算窗口内分配。</p><div class="sk-actions">';
      if (isArb) html += '<button id="sk-end-btn" class="sk-btn sk-btn-primary" type="button" data-requires-bsc="true"' + (transactReady ? '' : ' disabled') + '>结束轮次</button>';
      if (timeoutReady) html += '<button id="sk-end-timeout-btn" class="sk-btn sk-btn-secondary" type="button" data-requires-bsc="true"' + (transactReady ? '' : ' disabled') + '>到期结束</button>';
      html += '</div></div>';
    } else if (round.status === 4) {
      var settlementOpen = Math.floor(Date.now() / 1000) <= Number(round.endedAt) + Number(round.settlementWindow);
      if (isArb && settlementOpen) {
        html += '<div class="sk-action-box"><h4>分配资金</h4><p>两边分配合计必须等于资金池 ' + amount(total) + ' USDT。分配后进入双方可提现余额。</p>' +
          '<div class="sk-form-grid"><label>买家分得<input id="sk-buyer-payout" class="sk-input" inputmode="decimal" value="' + amountInput(round.buyerDeposit) + '" /></label><label>卖家分得<input id="sk-seller-payout" class="sk-input" inputmode="decimal" value="' + amountInput(round.sellerDeposit) + '" /></label></div>' +
          '<div class="sk-actions"><button class="sk-btn sk-btn-small" type="button" data-settle-fill="buyer">全给买家</button><button class="sk-btn sk-btn-small" type="button" data-settle-fill="seller">全给卖家</button><button class="sk-btn sk-btn-small" type="button" data-settle-fill="refund">按充值退回</button></div>' +
          '<button id="sk-settle-btn" class="sk-btn sk-btn-primary" type="button" style="width:100%;margin-top:9px;" data-requires-bsc="true"' + (transactReady ? '' : ' disabled') + '>确认分配</button></div>';
      } else if (!settlementOpen) {
        html += '<div class="sk-action-box"><h4>结算窗口已过</h4><p>窗口已关闭，不能再分配，任何人可以触发退款，保证金直接退回双方钱包。</p></div>';
      } else {
        html += '<div class="sk-action-box"><h4>等待分配</h4><p>结算窗口内会完成双方分配，分配后进入双方可提现余额。</p></div>';
      }
    } else if (round.status === 5) {
      html += '<div class="sk-action-box"><h4>已分配</h4><p>资金已经进入双方的可提现余额。</p></div>';
    } else if (round.status === 6) {
      html += '<div class="sk-action-box"><h4>已退款</h4><p>保证金已经直接退回双方钱包。</p></div>';
    }

    if (canRefundLocal(round) && round.status !== 5 && round.status !== 6) {
      html += '<div class="sk-action-box"><h4>退款</h4><p>当前已满足退款条件，任何人都可以触发。保证金直接退回双方钱包，不经过内部余额。</p><button id="sk-refund-btn" class="sk-btn sk-btn-secondary" type="button" data-requires-bsc="true"' + (transactReady ? '' : ' disabled') + '>退款到双方钱包</button></div>';
    }

    if (isArb && round.status !== 5 && round.status !== 6) {
      html += '<div class="sk-actions"><button id="sk-cancel-btn" class="sk-btn sk-btn-danger" type="button" data-requires-bsc="true"' + (transactReady ? '' : ' disabled') + '>取消并退款</button></div>';
    }

    container.innerHTML = html;
    container.classList.remove('hidden');
    bindDetailActions(round);
  }

  function bindDetailActions(round) {
    var depositButton = $('sk-deposit-btn');
    if (depositButton) {
      depositButton.addEventListener('click', function () {
        runButton(depositButton, '充值中…', async function () {
          var value = $('sk-deposit-amount').value.trim();
          var parsed = deps.ethers.parseUnits(value, 18);
          if (parsed <= 0n) throw new Error('充值金额必须大于 0');
          var current = requireAppWallet();
          await ensureBsc();
          var usdt = new deps.ethers.Contract(USDT_ADDRESS, USDT_ABI, current.signer);
          var allowance = await usdt.allowance(current.account, CONTRACT_ADDRESS);
          if (allowance < parsed) {
            showMessage('请在钱包中确认 USDT 授权。', '');
            var approveTx = await usdt.approve(CONTRACT_ADDRESS, parsed, { chainId: BSC_CHAIN_ID });
            await approveTx.wait();
          }
          var tx = await write().deposit(round.id, parsed, { chainId: BSC_CHAIN_ID });
          await tx.wait();
          showMessage('充值成功。', 'success');
          deps.showToast('保证金充值成功');
          await refresh();
        });
      });
    }

    var activateButton = $('sk-activate-btn');
    if (activateButton) {
      activateButton.addEventListener('click', function () {
        runButton(activateButton, '激活中…', async function () {
          requireAppWallet();
          await ensureBsc();
          var tx = await write().activate(round.id, { chainId: BSC_CHAIN_ID });
          await tx.wait();
          showMessage('轮次已激活。', 'success');
          await refresh();
        });
      });
    }

    var endButton = $('sk-end-btn');
    if (endButton) {
      endButton.addEventListener('click', function () {
        runButton(endButton, '结束中…', async function () {
          requireAppWallet();
          await ensureBsc();
          var tx = await write().endRound(round.id, { chainId: BSC_CHAIN_ID });
          await tx.wait();
          showMessage('轮次已结束，请在结算窗口内分配。', 'success');
          await refresh();
        });
      });
    }

    var timeoutButton = $('sk-end-timeout-btn');
    if (timeoutButton) {
      timeoutButton.addEventListener('click', function () {
        runButton(timeoutButton, '结束中…', async function () {
          requireAppWallet();
          await ensureBsc();
          var tx = await write().endRound(round.id, { chainId: BSC_CHAIN_ID });
          await tx.wait();
          showMessage('轮次已到期结束。', 'success');
          await refresh();
        });
      });
    }

    document.querySelectorAll('[data-settle-fill]').forEach(function (button) {
      button.addEventListener('click', function () {
        var mode = button.getAttribute('data-settle-fill');
        var buyer = $('sk-buyer-payout');
        var seller = $('sk-seller-payout');
        if (!buyer || !seller) return;
        var total = round.buyerDeposit + round.sellerDeposit;
        if (mode === 'buyer') {
          buyer.value = amountInput(total);
          seller.value = '0';
        } else if (mode === 'seller') {
          buyer.value = '0';
          seller.value = amountInput(total);
        } else {
          buyer.value = amountInput(round.buyerDeposit);
          seller.value = amountInput(round.sellerDeposit);
        }
      });
    });

    var settleButton = $('sk-settle-btn');
    if (settleButton) {
      settleButton.addEventListener('click', function () {
        runButton(settleButton, '分配中…', async function () {
          var buyerPayout = deps.ethers.parseUnits($('sk-buyer-payout').value.trim(), 18);
          var sellerPayout = deps.ethers.parseUnits($('sk-seller-payout').value.trim(), 18);
          var total = round.buyerDeposit + round.sellerDeposit;
          if (buyerPayout + sellerPayout !== total) throw new Error('两边分配合计必须等于资金池');
          if (!window.confirm('确认分配：买家 ' + amount(buyerPayout) + ' USDT，卖家 ' + amount(sellerPayout) + ' USDT？')) return;
          requireAppWallet();
          await ensureBsc();
          var tx = await write().settle(round.id, buyerPayout, sellerPayout, { chainId: BSC_CHAIN_ID });
          await tx.wait();
          showMessage('资金已分配，双方可以在下方提现。', 'success');
          await refresh();
        });
      });
    }

    var refundButton = $('sk-refund-btn');
    if (refundButton) {
      refundButton.addEventListener('click', function () {
        runButton(refundButton, '退款中…', async function () {
          requireAppWallet();
          await ensureBsc();
          var tx = await write().refund(round.id, { chainId: BSC_CHAIN_ID });
          await tx.wait();
          showMessage('已退款，保证金直接退回双方钱包。', 'success');
          await refresh();
        });
      });
    }

    var cancelButton = $('sk-cancel-btn');
    if (cancelButton) {
      cancelButton.addEventListener('click', function () {
        if (!window.confirm('确定取消这一轮并把保证金退回双方钱包吗？')) return;
        runButton(cancelButton, '取消中…', async function () {
          requireAppWallet();
          await ensureBsc();
          var tx = await write().cancelRound(round.id, deps.ethers.id('arbiter cancel'), { chainId: BSC_CHAIN_ID });
          await tx.wait();
          showMessage('轮次已取消，保证金已退回双方钱包。', 'success');
          await refresh();
        });
      });
    }
  }

  async function runButton(button, label, action) {
    if (busy) return;
    busy = true;
    var oldText = button.textContent;
    button.disabled = true;
    button.textContent = label;
    try {
      await action();
    } catch (error) {
      showMessage(friendly(error), 'error');
    } finally {
      busy = false;
      if (button.isConnected) {
        button.disabled = button.getAttribute('data-requires-bsc') === 'true'
          ? (!isSignedIn() || !isBsc())
          : false;
        button.textContent = oldText;
      }
    }
  }

  async function refreshWallet() {
    applyRoleCopy();
    var viewing = appWallet;
    var signedIn = isSignedIn();
    var connectBox = $('sk-connect-box');
    var connectTitle = $('sk-connect-title');
    var connectNote = $('sk-connect-note');
    var summary = $('sk-my-summary');
    var stateEl = $('sk-wallet-state');
    var connectButton = $('sk-connect-wallet');
    var switchButton = $('sk-switch-bsc');
    var roleEl = $('sk-role');
    var depositEl = $('sk-deposit');
    var balanceEl = $('sk-balance');
    var arbiterPanel = $('sk-arbiter-panel');
    var withdrawButton = $('sk-withdraw');
    var networkBadge = $('sk-network-status');
    var networkWarning = $('sk-network-warning');
    var networkWarningText = $('sk-network-warning-text');
    var createButton = $('sk-create-submit');

    renderAppWallet();

    if (!signedIn) {
      if (connectBox) connectBox.classList.remove('hidden');
      if (summary) summary.classList.add('hidden');
      if (stateEl) stateEl.textContent = '未连接本应用钱包';
      if (networkBadge) {
        networkBadge.textContent = 'BSC 主网';
        networkBadge.classList.remove('sk-network-wrong');
      }
      if (networkWarning) networkWarning.classList.add('hidden');
      if (createButton) createButton.disabled = true;
      if (connectButton) {
        connectButton.classList.remove('hidden');
        connectButton.disabled = connectingWallet;
        connectButton.textContent = connectingWallet ? '等待钱包确认…' : (viewing ? '连接钱包' : '选择钱包');
      }
      if (connectTitle) connectTitle.textContent = '选择本应用钱包';
      if (connectNote) connectNote.textContent = '只能从全局已关联并验证的钱包中选择；选定后还要连接它才能签名。';
      if (viewing && !account()) {
        if (connectTitle) connectTitle.textContent = '本应用钱包已断开';
        if (connectNote) connectNote.textContent = '本应用锁定 ' + short(viewing) + '，重新连接后才能签名和交易；也可以点上方“更换钱包”重新关联。';
        if (connectButton) connectButton.textContent = connectingWallet ? '等待钱包确认…' : '重新连接';
      } else if (viewing && state().bindingsLoaded && !appWalletIsKnown(viewing)) {
        if (connectTitle) connectTitle.textContent = '应用钱包已不在全局钱包中';
        if (connectNote) connectNote.textContent = '本应用引用的 ' + short(viewing) + ' 已被全局移除或替换，请重新选择应用钱包。';
        if (connectButton) connectButton.textContent = '重新选择';
      } else if (viewing && appWalletMismatch()) {
        if (connectTitle) connectTitle.textContent = '应用钱包与当前签名钱包不同';
        if (connectNote) connectNote.textContent = '本应用关联 ' + short(viewing) + '，当前全局签名钱包是 ' + short(account()) + '；应用钱包不会跟随全局切换。';
        if (connectButton) connectButton.textContent = '切换到应用钱包';
      }
      if (switchButton) switchButton.classList.add('hidden');
      if (roleEl) roleEl.textContent = '—';
      if (depositEl) depositEl.textContent = '— USDT';
      if (balanceEl) balanceEl.textContent = '— USDT';
      if (arbiterPanel) arbiterPanel.classList.add('hidden');
      if (withdrawButton) withdrawButton.disabled = true;
      return;
    }

    if (connectBox) connectBox.classList.add('hidden');
    if (summary) summary.classList.remove('hidden');
    var currentChain = Number(state().chainId);
    var onBsc = isBsc();
    if (networkBadge) {
      networkBadge.textContent = onBsc ? 'BSC 主网' : '钱包：' + walletChainLabel(currentChain) + ' · 不可用';
      networkBadge.classList.toggle('sk-network-wrong', !onBsc);
    }
    if (networkWarning) networkWarning.classList.toggle('hidden', !signedIn || onBsc);
    if (networkWarningText && !onBsc) {
      networkWarningText.textContent = '当前钱包在 ' + walletChainLabel(currentChain) + '。请先在钱包中切换到 BNB Smart Chain（BSC），DApp 才会允许发起交易。';
    }
    if (createButton) createButton.disabled = !signedIn || !onBsc;
    if (stateEl) {
      var myProfile = profileFor(viewing);
      var identity = (myProfile && myProfile.name ? myProfile.name + ' · ' : '') + short(viewing);
      stateEl.textContent = '本应用 ' + identity + (onBsc ? ' · BSC 主网' : ' · 当前 ' + walletChainLabel(currentChain) + '，请切换 BSC');
    }
    if (connectButton) {
      connectButton.classList.add('hidden');
      connectButton.disabled = connectingWallet;
      connectButton.textContent = '连接钱包';
    }
    if (connectTitle) connectTitle.textContent = signedIn ? '连接钱包，查看我的轮次' : '已关联钱包，当前为只读查看';
    if (connectNote) connectNote.textContent = signedIn
      ? '连接钱包后自动读取链上数据。'
      : '上方身份关联已生效；连接签名钱包后才能充值、提现和结算。';
    if (switchButton) switchButton.classList.toggle('hidden', !signedIn || onBsc);
    if (roleEl) roleEl.textContent = myRoles().join(' / ');
    if (depositEl) depositEl.textContent = amount(lockedDeposit()) + ' USDT';
    if (arbiterPanel) arbiterPanel.classList.toggle('hidden', !isArbiter());

    try {
      var balance = await read().balance(viewing);
      if (balanceEl) balanceEl.textContent = amount(balance) + ' USDT';
      if (withdrawButton) withdrawButton.disabled = !signedIn || !onBsc || balance <= 0n;
    } catch (error) {
      if (balanceEl) balanceEl.textContent = '— USDT';
      if (withdrawButton) withdrawButton.disabled = true;
    }
    renderAppWallet();
  }

  function myRoles() {
    if (!isSignedIn()) return [];
    var current = viewAccount();
    if (!current) return [];
    if (!metaReady) return ['识别中…'];
    var roles = [];
    if (isArbiterView()) roles.push('仲裁者');
    var isBuyer = rounds.some(function (round) { return lower(round.buyer) === lower(current); });
    var isSeller = rounds.some(function (round) { return lower(round.seller) === lower(current); });
    if (isBuyer) roles.push('买家');
    if (isSeller) roles.push('卖家');
    if (!roles.length) roles.push('观察者');
    return roles;
  }

  function lockedDeposit() {
    if (!isSignedIn()) return 0n;
    var current = viewAccount();
    var total = 0n;
    if (!current) return total;
    rounds.forEach(function (round) {
      if (round.status < 1 || round.status > 4) return;
      if (lower(round.buyer) === lower(current)) total += round.buyerDeposit;
      if (lower(round.seller) === lower(current)) total += round.sellerDeposit;
    });
    return total;
  }

  async function refresh() {
    if (!ABI.length) {
      showMessage('合约 ABI 没有加载，请刷新页面。', 'error');
      return;
    }
    if (loading) return;
    loading = true;
    if (!rounds.length) {
      var list = $('sk-round-list');
      if (list) list.innerHTML = '<div class="sk-empty">正在读取链上数据…</div>';
    }
    try {
      await refreshMeta();
      var next = Number(await read().nextRoundId());
      var start = Math.max(1, next - MAX_ROUNDS);
      var loaded = [];
      for (var id = start; id < next; id += 1) {
        loaded.push(await readRound(id));
      }
      loaded.reverse();
      rounds = loaded;
      if (selectedId && !rounds.some(function (item) { return item.id === selectedId; })) selectedId = 0;
      var lookupAddresses = [arbiterAddress, appWallet, account()];
      rounds.forEach(function (round) {
        lookupAddresses.push(round.buyer, round.seller);
      });
      await resolveProfiles(lookupAddresses);
      renderMetaText();
      renderList();
      if (selectedId) renderDetail(selectedId);
      else if ($('sk-round-detail')) $('sk-round-detail').classList.add('hidden');
      await refreshWallet();
    } catch (error) {
      showMessage('读取链上数据失败：' + friendly(error), 'error');
      var container = $('sk-round-list');
      if (container) container.innerHTML = '<div class="sk-empty">读取失败，请检查网络后点刷新。</div>';
    } finally {
      loading = false;
    }
  }

  async function createRound(event) {
    event.preventDefault();
    var button = $('sk-create-submit');
    if (!button) return;
    await runButton(button, '创建中…', async function () {
      requireAppWallet();
      await ensureBsc();
      var buyer = $('sk-buyer').value.trim();
      var seller = $('sk-seller').value.trim();
      if (!deps.ethers.isAddress(buyer) || !deps.ethers.isAddress(seller)) throw new Error('买家、卖家地址格式不正确');
      if (lower(buyer) === lower(seller)) throw new Error('买家和卖家不能是同一个地址');

      var offBscParties = [];
      [[buyer, '买家'], [seller, '卖家']].forEach(function (item) {
        var wallet = walletForAddress(item[0]);
        if (wallet && wallet.chainId && Number(wallet.chainId) !== BSC_CHAIN_ID) {
          offBscParties.push(item[1] + '（' + walletChainLabel(wallet.chainId) + '）');
        }
      });
      if (offBscParties.length && !window.confirm(offBscParties.join('、') + ' 关联的不是 BSC 网络。本轮次只能收 BSC USDT，请确认对方有 BSC 钱包和 BSC USDT。仍要继续创建吗？')) return;

      var buyerTarget = deps.ethers.parseUnits($('sk-buyer-target').value.trim(), 18);
      var sellerTarget = deps.ethers.parseUnits($('sk-seller-target').value.trim(), 18);
      if (buyerTarget <= 0n || sellerTarget <= 0n) throw new Error('保证金目标必须大于 0');

      var fundingMinutes = Number($('sk-funding-minutes').value);
      var activationMinutes = Number($('sk-activation-minutes').value);
      var maxMinutes = Number($('sk-max-minutes').value);
      var settleHours = Number($('sk-settle-hours').value);
      if (![fundingMinutes, activationMinutes, maxMinutes, settleHours].every(function (value) { return Number.isFinite(value) && value > 0; })) {
        throw new Error('时间参数必须大于 0');
      }

      var lookupOk = await resolveProfiles([buyer, seller, arbiterAddress]);
      if (lookupOk) {
        var unbound = [];
        if (!profileFor(buyer)) unbound.push('买家');
        if (!profileFor(seller)) unbound.push('卖家');
        if (unbound.length && !window.confirm(unbound.join('、') + '钱包还没有关联脉动账号，创建后只能显示缩写地址。仍要继续创建这一轮吗？')) return;
      }

      var latestBlock = await getReadProvider().getBlock('latest');
      var now = latestBlock && latestBlock.timestamp ? Number(latestBlock.timestamp) : Math.floor(Date.now() / 1000);
      var tx = await write().createRound(
        buyer,
        seller,
        buyerTarget,
        sellerTarget,
        now + Math.ceil(fundingMinutes * 60),
        Math.ceil(activationMinutes * 60),
        Math.ceil(maxMinutes * 60),
        Math.ceil(settleHours * 3600),
        { chainId: BSC_CHAIN_ID }
      );
      await tx.wait();
      var next = Number(await read().nextRoundId());
      selectedId = next - 1;
      showMessage('轮次 #' + selectedId + ' 已创建。', 'success');
      deps.showToast('轮次创建成功');
      await refresh();
    });
  }

  async function withdraw() {
    var button = $('sk-withdraw');
    if (!button) return;
    await runButton(button, '提现中…', async function () {
      var current = requireAppWallet();
      await ensureBsc();
      var balance = await read().balance(appWallet);
      if (balance <= 0n) throw new Error('当前没有可提现余额');
      var tx = await write().withdraw(balance, { chainId: BSC_CHAIN_ID });
      await tx.wait();
      showMessage('提现成功。', 'success');
      deps.showToast('提现成功');
      await refreshWallet();
    });
  }

  async function switchBsc(event) {
    var button = event && event.currentTarget ? event.currentTarget : $('sk-switch-bsc');
    if (!button) return;
    await runButton(button, '切换中…', async function () {
      requireAppWallet();
      await ensureBsc();
      showMessage('已切换到 BSC 主网。', 'success');
      await refresh();
    });
  }

  async function connectWallet() {
    if (connectingWallet) return;
    connectingWallet = true;
    await refreshWallet();
    try {
      if (window.ethereum && deps.connectWallet) {
        await deps.connectWallet();
      } else if (deps.connectWalletConnect) {
        await deps.connectWalletConnect();
      } else if (deps.connectWallet) {
        await deps.connectWallet();
      }
      if (account()) await refresh();
    } finally {
      connectingWallet = false;
      await refreshWallet();
    }
  }

  function bindEvents() {
    var enter = $('sk-enter-contract');
    if (enter) enter.addEventListener('click', openContract);

    var connect = $('sk-connect-wallet');
    if (connect) connect.addEventListener('click', function () { handleAppConnectClick().catch(function (error) { showMessage(friendly(error), 'error'); }); });

    var appWalletChange = $('sk-app-wallet-change');
    if (appWalletChange) appWalletChange.addEventListener('click', function () { toggleAppWalletPicker(); });

    var appWalletOptions = $('sk-app-wallet-options');
    if (appWalletOptions) appWalletOptions.addEventListener('click', handleAppWalletPick);

    var switchButton = $('sk-switch-bsc');
    if (switchButton) switchButton.addEventListener('click', switchBsc);

    var networkWarningSwitch = $('sk-network-warning-switch');
    if (networkWarningSwitch) networkWarningSwitch.addEventListener('click', switchBsc);

    var refreshButton = $('sk-refresh');
    if (refreshButton) refreshButton.addEventListener('click', function () { refresh(); });

    var createForm = $('sk-create-form');
    if (createForm) createForm.addEventListener('submit', createRound);

    bindWalletCombos();

    var withdrawButton = $('sk-withdraw');
    if (withdrawButton) withdrawButton.addEventListener('click', withdraw);

    var copyButton = $('sk-copy-contract');
    if (copyButton) {
      copyButton.addEventListener('click', async function () {
        try {
          await deps.copyText(CONTRACT_ADDRESS);
          showMessage('合约地址已复制。', 'success');
        } catch (error) {
          showMessage('复制失败，请手动选择地址。', 'error');
        }
      });
    }
  }

  function init(options) {
    deps = options;
    if (!deps || !deps.ethers) return;
    if (!ABI.length) {
      console.error('StockKing ABI missing');
      return;
    }
    bindEvents();
    initialized = true;
    if ($('sk-contract-address')) $('sk-contract-address').textContent = short(CONTRACT_ADDRESS);
    if ($('sk-detail-contract')) $('sk-detail-contract').textContent = short(CONTRACT_ADDRESS);
    if ($('sk-bscscan-link')) $('sk-bscscan-link').href = 'https://bscscan.com/address/' + CONTRACT_ADDRESS + '#code';
    refreshMeta().catch(function () { /* ignore */ });
    setInterval(function () {
      if (document.hidden) return;
      var contractView = $('stock-king-contract-view');
      if (!contractView || contractView.classList.contains('hidden')) return;
      if (!busy) refresh();
    }, 30000);
  }

  function onWalletChanged() {
    if (!initialized) return;
    var contractView = $('stock-king-contract-view');
    if (contractView && !contractView.classList.contains('hidden')) {
      validateAppWallet();
      renderAppWallet();
      refreshWallet().catch(function () { /* ignore */ });
      renderList();
      if (selectedId) renderDetail(selectedId);
    }
  }

  window.StockKingApp = {
    init: init,
    openDetail: openDetail,
    openContract: openContract,
    showApps: showApps,
    close: close,
    onWalletChanged: onWalletChanged,
    refresh: refresh
  };
})();
