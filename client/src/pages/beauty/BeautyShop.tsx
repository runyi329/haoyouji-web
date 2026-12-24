/**
 * 奢贝美容院 - 商城
 * 首页即商城：/beauty 直接展示全部商品，旧路径 /beauty/shop 统一重定向到首页，保留历史链接可用。
 */
import { Redirect } from "wouter";

export default function BeautyShop() {
  return <Redirect to="/beauty" replace />;
}
