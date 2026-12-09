/**
 * 兼容导出：相机扫码已迁移到全商城共用的 components/scanner/CameraScanner。
 * 旺咔页面保持原有 import 路径不变，后续其他商城统一从 components/scanner 引入。
 */
export { CameraScanner as WangkaScanner } from "@/components/scanner/CameraScanner";
