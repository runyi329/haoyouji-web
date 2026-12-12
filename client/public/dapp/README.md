# BEP-20 代币工具与双链钱包资产

这是一个同时查询 BSC（ChainID 56）和 Ethereum（ChainID 1）的钱包资产页面。普通用户连接钱包后直接查看当前钱包在两条链上的原生币与已绑定代币余额，地址簿只用于额外观察地址；管理员登录脉动网后，页面底部的“管理员工具”折叠区才会出现 BSC 发币和代币管理入口。

## 文件

- `index.html`：部署与代币查询页面，已内嵌 ABI 和 bytecode。
- `SimpleToken.sol`：固定总量 BEP-20 合约源码。
- `build/SimpleToken.json`：编译产物，包含 ABI、bytecode、deployedBytecode、源码和编译参数。
- `vendor/ethers.umd.min.js`：ethers v6.13.4 UMD 运行库，避免依赖第三方 CDN。
- `vendor/walletconnect-provider.js`：WalletConnect Ethereum Provider 2.26.1 的本地浏览器包，点击 WalletConnect 时才加载。
- `vendor/walletconnect-LICENSE.md`：WalletConnect 运行库的许可文本。
- `vendor/qrcode.min.js`：本地二维码生成运行库，用于收款地址二维码，不依赖第三方 CDN。
- `vendor/qrcode-LICENSE.txt`：二维码运行库的 MIT 许可文本。

## 入口

52 号账本首页的 DApp 入口默认指向站内路径 `/dapp`，不需要单独配置 `dapp` 子域名。管理员也可以在入口设置中改成完整 URL。

## 合约规格

- Solidity 0.8.20
- OpenZeppelin Contracts 5.0.2
- 优化器开启，runs 200
- EVM 版本：paris
- 固定总量，部署时一次性铸造给部署钱包
- 无 Owner、无增发、无暂停、无黑白名单、无税、无转账限制
- 小数位固定 18 位
- 页面传入的 `initialSupply` 是已经按 18 位小数换算后的最小单位数量

## 页面功能

- 连接注入式钱包（币安钱包 DApp 浏览器、MetaMask 等 `window.ethereum` 钱包）
- 支持 WalletConnect：普通浏览器里显示二维码或打开钱包按钮，由手机钱包完成连接和签名
- 页面加载时通过 `eth_accounts` 静默恢复钱包已授权的账户，不重复弹窗；首次使用或钱包撤销授权后仍需点击连接
- 资产查询不要求钱包切换网络；连接 BSC 或 Ethereum 钱包都可以同时读取两条链的公开余额
- 填写代币名称、符号、总量，校验后调用 `ContractFactory.deploy`
- 显示等待钱包确认、交易已提交、部署成功、失败等状态
- 成功后显示交易哈希、合约地址、BscScan 链接和复制按钮
- 部署成功的新币自动加入代币查询列表
- 可绑定任意 BSC BEP-20 或 Ethereum ERC-20 合约地址，读取名称、符号、小数位、总供应量
- 支持添加最多 20 个 EVM 观察钱包；连接中的当前钱包不需要先加入地址簿，资产页会同时查询 BSC 和 Ethereum
- 支持绑定最多 40 个代币，代币会显示在每个已添加钱包下，并按所属链显示角标
- 资产页按“总资产估值 + 币种列表”展示，每种币显示圆形图标、名称、余额和 USD 估值；地址和网络只做弱化提示
- 资产页顶部提供“钱包验证”：连接钱包后签署一段说明文字，服务端用 `ethers.verifyMessage` 验签，证明该钱包属于当前脉动网账号；签名不花 Gas、不授权扣款
- 收付页支持 BSC USDT、Ethereum USDT、Ethereum USDC 收款二维码和链上转账；二维码只包含当前钱包地址，不包含金额
- 转账前校验收款地址、金额精度和可用余额，自动切换到目标网络，调用 ERC-20 `transfer` 后在钱包中确认；提交和确认状态都会显示交易哈希与区块浏览器链接
- 充值页支持 BSC / Ethereum 的 USDT 充值：登录脉动网后创建订单，连接 WalletConnect 可直接打开钱包支付；不连接钱包也可以复制地址、金额或扫码，从交易所提币后填写 TxID
- 充值订单会生成唯一金额和平台收款地址，30 分钟内有效；到账后自动加入站内 USDT 余额。充值流程不要求钱包签名绑定，每笔支付仍需在钱包中确认
- 汇总当前钱包和观察地址的 BNB、ETH 数量与 USD 估算总资产；未定价代币会单独提示，不计入总资产
- 普通用户页面顶部显示脉动账号头像和昵称，下面直接是钱包资产与当前钱包状态；没有头像时显示昵称首字
- 顶部账户栏默认紧凑，只显示脉动头像、昵称、连接状态和管理按钮；点“管理”才展开查询网络、BNB/ETH 余额和断开连接
- 地址统一显示为 `0x1234…abcd` 缩写，点击弹出完整地址和复制按钮；地址簿里的地址也使用同一交互
- 资产标题旁提供小刷新图标，支持每分钟自动刷新和移动端下拉刷新
- 钱包地址簿和代币列表登录脉动网账号后保存到腾讯云 MySQL，手机和电脑登录同一账号可同步
- 未登录时地址簿仍可保存在本机 `localStorage`；首次登录会把本机地址簿导入账号
- 页面每 60 秒自动拉取账号地址簿；页面重新可见时也会检查更新
- 合约源码、源码链接和编译信息放在管理员工具折叠区，普通用户不可见

## 多钱包资产看板

- 资产页按币种展示：圆形图标、代币名称、余额和 USD 估值；每个钱包一个分组，当前钱包自动置顶，资产行下方显示 BSC 或 Ethereum 小角标
- 顶部汇总：钱包数量、BNB/ETH 合计、估算总资产；没有资产时显示“这个钱包在 BSC 和 Ethereum 上还没有代币”并给出添加入口
- 钱包和代币余额分别通过 BSC、Ethereum 的 Multicall3 批量读取，减少公共 RPC 请求次数
- 代币名称、符号、小数位和总供应量缓存在浏览器 `localStorage`，下次打开先显示缓存，再后台刷新
- 默认代币一次性加入 BSC USDT、R8、VBT 和 Ethereum USDT、USDC、PLUME、WBTC，之后资产页会自动调用各自的 `balanceOf` 查询余额
- 价格来自 DexScreener，服务端按链缓存 60 秒；服务端行情不可用时，前端分别读取 PancakeSwap V2 的 WBNB/USDT 和 Uniswap V2 的 WETH/USDC 储备估算 BNB、ETH 价格；USDT、USDC 按 1 美元兜底，WBTC、VBT 也有链上交易对兜底，PLUME 读取 Uniswap V3 的 PLUME/USDC 池价格
- 价格缺失时显示“未定价”或“—”，不会把“取不到价格”显示成 `$0.00`；资产概览会显示最后更新时间
- 地址簿是账号级数据，不包含私钥、助记词或签名权限，只用于只读查询公开余额

## 充值到脉动钱包

- 登录脉动网账号后，在“充值”Tab 选择 BSC 或 Ethereum、输入金额；最低 500 USDT，单笔最高 100,000 USDT
- 创建订单后，平台从 `wallet_addresses` 中选择对应网络的启用收款地址，并在金额后加唯一尾数；页面显示应付金额、平台地址、二维码、订单号和 30 分钟倒计时
- 连接 WalletConnect 后点“打开钱包支付”，页面会切换到订单网络，调用 USDT `transfer` 把应付金额转给平台地址；每笔交易都需要在钱包中确认，连接一次不会自动扣款
- 交易所用户可复制应付金额和地址，或扫描只包含地址的二维码提币；转账后展开“已从交易所转账，填写 TxID”，提交 0x 开头的 64 位交易哈希
- 到账后订单变为“已到账”，站内余额刷新；确认中、过期、取消和继续充值都有独立状态
- 本页不要求签名绑定，也不托管资产；`FAST_PREVIEW=true` 的本地预览不会启动链上扫描器，不能用于验证真实自动到账

### 服务端接口与数据表

- `GET /api/dapp/wallet-book`：读取当前登录用户的地址簿和代币列表
- `PUT /api/dapp/wallet-book`：整行替换当前用户的地址簿；最多 20 个钱包、40 个代币
- `GET /api/dapp/token-prices?chain=bsc|ethereum&contracts=...`：按链读取原生币和指定代币的 USD 价格
- 数据表：腾讯云 MySQL `crm_db.dapp_wallet_books`，`user_id` 为主键，地址簿以 JSON 文本保存；代币记录为 `{ chainId, address }`，旧版纯地址记录读取时按 BSC 迁移
- 地址簿接口要求脉动网登录会话，身份代入和只读支持会话不能读写；价格接口是公开的只读代理
- 服务端只做数据存储和价格代理，不托管资产、不代签交易
- `POST /api/dapp/wallet-bindings/nonce`：为当前账号和钱包生成 10 分钟有效的签名消息与 nonce
- `POST /api/dapp/wallet-bindings/verify`：校验 `personal_sign` 签名并保存钱包绑定；一个钱包只能绑定一个脉动账号
- `GET /api/dapp/wallet-bindings`：读取当前账号已绑定的钱包
- `DELETE /api/dapp/wallet-bindings/:address`：解除当前账号的钱包绑定
- 数据表：腾讯云 MySQL `dapp_wallet_bindings`，保存 `user_id`、唯一小写钱包地址、签名时的 ChainID、绑定时间和验证时间；不保存私钥、助记词或签名
- `GET /api/dapp/recharge/config`：读取最低充值额、站内 USDT 余额和 BSC / Ethereum 网络配置
- `POST /api/dapp/recharge/orders`：创建充值订单，复用现有 `recharge_orders` 建单、唯一金额和随机收款地址逻辑
- `GET /api/dapp/recharge/orders/:orderNo`：查询当前账号的订单状态、应付金额、地址和剩余时间
- `POST /api/dapp/recharge/orders/:orderNo/submit`：提交钱包交易哈希或交易所 TxID，进入链上核对
- `POST /api/dapp/recharge/orders/:orderNo/cancel`：取消待支付订单
- 充值接口只允许原生登录会话，拒绝身份代入和只读支持会话；订单写入现有 `crm_db.recharge_orders`，到账后写 `users.balance`、`balance_history` 和 `af_manual_balances`

## 使用方式

1. 普通用户打开 `https://jiangyuchen.cn/dapp`，顶部是当前钱包连接卡，左侧显示脉动头像；下方分为“资产 / 充值 / 收付 / 地址簿 / 代币管理”五个 Tab。页面不显示代币发行规格、合约源码或部署入口。
2. 管理员登录脉动网后打开同一地址，页面底部的“管理员工具”默认收起；展开后才会看到 BEP-20 代币工具、源码和发币入口。安全提示也默认收起。
3. 点击“连接钱包”，通过 WalletConnect 在手机钱包中确认连接；连接在哪条链不影响双链资产查询。
4. 填写名称、符号和总量，点击“部署代币”，在钱包中确认交易并支付 BNB Gas。
5. 部署成功后复制合约地址，在钱包里选择“添加代币”即可显示余额。
6. 连接钱包后，“资产”Tab 会直接查询当前钱包，不需要先去地址簿添加；地址簿只用于额外观察地址。
7. 在“地址簿”Tab 里添加观察地址和备注；这里只做公开余额查询，不需要私钥，也不代表地址所有权。登录脉动网账号后，地址簿会自动同步到账号。
8. 在“代币管理”Tab 里选择 BSC 或 Ethereum，查看默认代币或绑定其他已发行代币。一个合约对应一个代币，绑定后该代币会显示在每个钱包的资产表中。
9. 在“资产”Tab 查看汇总和每个钱包的余额；点标题旁的小刷新图标刷新，或下拉刷新；点“同步”会重新拉取账号地址簿。资产页顶部的“钱包验证”卡片可以发起签名绑定，已验证的钱包会显示绿色“已验证”标识。
10. 在“收付”Tab 选择网络和币种，把收款二维码或地址发给付款人；二维码只包含地址。转账时填写收款地址和金额，核对可用余额与 Gas 提示后在钱包中确认。页面不会托管资产，也不会代签交易。
11. 在“充值”Tab 选择 BSC 或 Ethereum，输入 500 USDT 以上金额并创建订单；连接钱包后点“打开钱包支付”，或在交易所按页面金额和地址提币后填写 TxID。充值不需要钱包签名绑定。

## 权限控制

- `/dapp`、`/dapp/` 和 `/dapp/index.html` 由 Express 在返回 HTML 前验证脉动网登录会话。
- 只有 `admin` 或 `super_admin` 角色会拿到带 `window.__DAPP_CAN_DEPLOY__ = true` 的页面；其他用户拿到的是只读查询页。
- 未登录、会话失效、身份代入和只读支持会话都不会获得发币入口。
- `/dapp/vendor/*` 等静态运行库仍然公开，不受影响。
- 这是 Web2 页面权限，不是链上权限。无 Owner 合约无法阻止任何人在站外部署自己的币；这里的门禁只控制“从脉动网页面进入发币功能”。

## WalletConnect 配置

WalletConnect 使用脉动自己的 Reown Project ID，已写入 `index.html` 的 `WALLETCONNECT_PROJECT_ID` 常量。Project ID 是 DApp 的公开标识，不是私钥，可以安全地出现在前端代码里。

- 当前 Project：`maidong / 脉动 BEP-20 DApp`
- 当前常量值：`c4c30b5550bcb22e38679aae6cfed61f`
- 更换 Project 时，修改常量后重新生成页面即可；普通用户不需要自己填写
- 如果以后把常量清空，页面会回退到设置弹窗，并把填写值保存在当前浏览器 `localStorage`
- 正式上线前建议在 Reown 后台验证 `jiangyuchen.cn` 域名，减少生产环境的风控提示

## BscScan 源码验证

在 BscScan 的合约验证页面选择 Solidity 单文件或标准 JSON 验证，使用：

- Compiler：`v0.8.20+commit.a1b79de6`
- Optimization：`Yes`，Runs `200`
- EVM Version：`paris`
- License：MIT
- 源码：`SimpleToken.sol`

合约通过 OpenZeppelin 的 ERC20 实现，BscScan 验证时需要包含 OpenZeppelin 依赖；使用标准 JSON 验证时，请把 `@openzeppelin/contracts` 相关源码一并提交。也可以使用 Remix 或 Hardhat 的 BscScan 验证插件自动处理依赖。

## 安全说明

- 页面不要求助记词、私钥或钱包密码，只使用钱包连接和签名。
- 输入钱包地址查询是只读操作，只读取公开链上余额，不代表地址归属或资产所有权；地址簿和绑定列表也不是所有权证明。
- 钱包签名验证只签署“脉动网钱包绑定”说明文字，不包含转账、授权或扣款；服务端只保存地址、账号和验证时间。
- 收款二维码只编码当前钱包地址，不包含金额或付款请求；付款人仍需自行选择正确网络和币种。
- USDT / USDC 转账由当前钱包直接发起，页面不托管资产、不保存私钥；跨链转账可能丢失资产，务必核对网络。
- 充值页的二维码只包含平台收款地址，不包含金额；请按订单页显示的唯一金额转账，否则可能无法自动匹配。
- 充值不要求钱包签名绑定；WalletConnect 只用于发起 USDT 转账，每笔转账都要在钱包中再次确认。
- 账号同步只保存钱包地址、备注和代币合约地址；不会保存私钥、助记词、签名或交易权限。
- 页面只有轻量的页面门禁后端，不托管资产，不收取平台费，只消耗 BNB Gas。
- 合约部署后不可修改；参数填错只能重新部署。
- 没有 Owner 意味着没有管理员可以增发、暂停、恢复或修改规则。
- 不要把代币转入合约地址；转入合约地址的代币通常无法取回。
- 正式使用前建议先在 BSC 测试网验证流程，并考虑对合约做独立审计。
