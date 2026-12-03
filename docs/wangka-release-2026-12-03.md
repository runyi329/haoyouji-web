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
- 生产兼容补丁：库存初始化34项、页面交互45项、分类88项、目录1项、钱包数学419项，共587项通过；生产构建通过。生产旧类型基线报642条（含目标ES5的既有BigInt问题）；正在以同一工具链比较原生产SHA与补丁，未改编译配置或历史基线。
- 原18个目录条目/展开项源码逐字不变，只追加一款旺咔商品。
- 原 `adminUpdateSkuState/createOrder/createCartOrder/createAnnualOrder/publicAvailability` 路由 initializer 与生产基线逐字一致。
- 生产年单套件有一个已有 `adminUpdateSkuState` 旧指纹失败：原生产 SHA 与本补丁都是 `260d28935efbca1ae5b51f7456fc09e27614afdfe6d94c6d41a88c0754bab59c`，测试旧期望为 `9f98cd...`。未改旧指纹、未弱化或跳过该测试；同组其余112项通过。
- 未以实际扣款或提交订单做测试，不宣称验证过真钱支付成功。

部署运行、正式库存及手机页面最终验收以本次 Actions 精确 SHA 及外部验收结果为准；仅提交或推送不等于已经上线。
