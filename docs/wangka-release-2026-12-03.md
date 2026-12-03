# 旺咔 GranataPet 首款发布记录（2026-12-03）

## 用户确认

- 商品：GranataPet DeliCATessen Summer Edition Surf’n’Turf，牛肉与海鲜，200g/罐，成猫全价湿粮。
- 单价：45 CNY/罐；U 为平台 `getCryptoPrices` 的有效 `usdtCnyRate` 实时折算，两位小数，不写死汇率或 U 金额。
- 用户明确授权“推送吧，开放购买”，并于北京时间 2026-12-03 17:56 确认“库存1000好了”。
- 唯一 productKey：`wangka-granatapet-surf-turf`；唯一 skuId：`surf-turf-beef-seafood-200g`。
- 每单上限10罐是商城规格限制，不是库存数量。

## 生产基线与发布边界

当前成功生产基线为 `98d62f96660e990d4b3926df042990060768d3f9`，对应既有部署 `47022406275`。本次生产补丁位于分支 `release/wangka-granatapet-20261203`，提交 `111a89edb1befe10169b516fe23d3c04b189d275`，必须通过 `deploy.yml` 对该分支执行一次 `workflow_dispatch`，并验收对应精确 SHA。

**本主线提交仅源码交接，须使用 `[skip ci]`，不得部署 main。** 主线包含尚未完成生产迁移及放行的 D07–D43 架构。生产当前没有 `productBasics.catalog`，也没有 D08/D16/D41 相关结构。既有多次发布已采用“当前生产基线独立补丁发布 + main 源码同步”模式，本次沿用，不把商品上架夹带成全商城迁移。

生产页使用生产现有 `getMibanLimitedProduct` 目录、`limitedProduct.publicCollections/publicAvailability` 门禁、原 `LimitedProductCart` 和 `/limited/:productKey/buy` 统一结算。主线源码保留主线当前真实目录 hook 与 D35 身份、分类门禁。二者差异是各自现有架构的兼容，不可直接用主线整页覆盖生产。

## 1000罐登记

生产 canonical SKU 初始化仅为上述精确 productKey+skuId 调用 `server/wangka-initial-stock.ts`。使用独占事务连接，`INSERT IGNORE` 首次登记1000、佣金关闭，并在同一事务写既有 `miban_limited_stock_movements` 的 `manual_adjust` 流水，0→1000，note 含用户确认来源及 `wangka-launch-20261203` 标记。服务执行的 operator 为 NULL，不伪造管理员身份。

已有行一律不改，包括库存已扣减为999、已售罄为0或运营停用；重复初始化不重复流水、不重新补库。任何失败回滚并抛出；提交状态不明不冒成功。其他SKU仍保留原初始化逐字不变，没有新增迁移或 DDL。

生产现有供货商归属允许未分配新单，旺咔当前尚未绑定商家。没有假绑供货商，没有自动认领历史订单；需后续在原商家管理中由真实管理员分配履约方。这不是当前生产购买硬门禁。

## 素材与页面

七个已确认文件均使用正式腾讯 COS：`haoyouji-images-1396946788`，`ap-shanghai`，前缀 `miban-shebei/wangka/granatapet-surf-turf/v1/`。共享映射为 `shared/wangka-selection-assets.ts`，全部 GET 200，逐字节 SHA256 与已确认图源一致。没有重新查看用户附件，也没有改图、裁切或移除原品牌标志。

列表保持165px横卡、左官方完整罐图右文；详情保持方形主图、四章连续海报、原装图片弹层、营养与来源。数量控件、加入购物车、立即购买及底部合计共用同一数量。库存、分类或价格无效禁购；报价失败只撤下 U 显示，不显示假0U。

正式列表：https://jiangyuchen.cn/p/proj_hzxm2t/limited/wangka

正式详情：https://jiangyuchen.cn/p/proj_hzxm2t/limited/wangka-granatapet-surf-turf

购买仍为原结算：https://jiangyuchen.cn/p/proj_hzxm2t/limited/wangka-granatapet-surf-turf/buy?sku=surf-turf-beef-seafood-200g&quantity=1

## 已完成离线检查

- 主线：旺咔目录及页面67项通过；加钱包数学、基础资料与实物额度共549项通过；基线类型检查和生产构建通过。
- 生产兼容补丁：库存初始化34项、页面交互45项、分类88项、目录1项、钱包数学419项，共587项通过；生产构建通过。以同一工具链对真实生产基线与本补丁分别执行完整 `tsc --noEmit --incremental false`，两者均2460条历史诊断，错误多重集差异为空，零新增类型错误；未改编译配置或历史基线。不宣称旧仓全量类型检查通过。
- 原18个目录条目/展开项源码逐字不变，只追加一款旺咔商品。
- 原 `adminUpdateSkuState/createOrder/createCartOrder/createAnnualOrder/publicAvailability` 路由 initializer 与生产基线逐字一致。
- 生产年单套件有一个已有 `adminUpdateSkuState` 旧指纹失败：原生产 SHA 与本补丁都是 `260d28935efbca1ae5b51f7456fc09e27614afdfe6d94c6d41a88c0754bab59c`，测试旧期望为 `9f98cd...`。未改旧指纹、未弱化或跳过该测试；同组其余112项通过。
- 未以实际扣款或提交订单做测试，不宣称验证过真钱支付成功。
- 正式编译前端的本地只读验收：320/375/430各18项核心检查通过，真实45元与有效实时U、四图顺序和无缝衔接、原装弹窗/来源、无横向溢出、无未捕获JS错误和业务写请求。部署前后端无新SKU时按钮按真实状态禁用；不模拟库存或身份。全站既有外链Nunito字体CORS失败及匿名主题设置401另有网络警告，不宣称控制台/网络全绿。

部署运行、正式库存及手机页面最终验收以本次 Actions 精确 SHA 及外部验收结果为准；仅提交或推送不等于已经上线。

## 正式发布结果

北京时间2026-12-03 18:27，Actions [47085026278](https://github.com/runyi329/haoyouji-web/actions/runs/47085026278) 对生产分支的精确提交 `111a89edb1befe10169b516fe23d3c04b189d275` 部署成功。只触发一次 `workflow_dispatch`；main 的源码交接提交为 `52d55984d2eb9a7fbc8f87a03d487848af0a3912`，带 `[skip ci]`，没有部署 main。

- 正式列表、详情与原buy路由均HTTP200，入口静态资源缓存正常，线上实际加载 `WangkaSelection-Bdh2-3-n.js`。
- 正式公开availability精确SKU：`isOnSale=true`、`isOffShelf=false`、`stockQty=1000`、`isSkuActive=true`、`collectionIsActive=true`。
- 18:27独立mysql2只读一致性事务核验：SKU实际库存1000，active=1、commission=0；唯一初始库存流水为0→1000、delta1000，order/operator为NULL，说明标记正确，全部流水合计等于实际库存。没有手工SQL写库或导入原db.ts。
- 正式域320/375/430手机各26项、共78项核心验收通过：165px横卡、45元/罐和有效实时U、四张真实COS图有序无缝、原装弹窗/来源、1→2→10→1与90/450/45元及对应U联动、上下限、三个购买/加购按钮启用、原购物车精确payload、完整SKU与quantity=1跳转原结算、返回后购物车保持、无横向溢出。
- 三尺寸均无未捕获JS异常、无业务写请求；匿名结算提示登录属原权限机制，不伪造身份或资产，不点击最终付款。全站既有字体CORS和匿名主题401分别留存，不宣称控制台/网络全绿或真钱扣款成功。
- 项目外证据：`production-deploy-result.json`、`production-stock-verified.json`、`production-mobile-qa.json`、`production-type-delta.json`，均保存在本任务 `/home/ubuntu/wangka-granatapet/research/`。

本款已经正式开放购买；库存只在首次登记时写入，后续真实售出按原流程扣减，不通过重启或本次记录归档补回。
