import { useEffect } from "react";

/**
 * /dapp 的轻量入口。
 *
 * 真正的部署页是 client/public/dapp/index.html 的静态 DApp；
 * 这里只负责把 React 路由跳转到静态页，避免把钱包和合约代码
 * 打进主应用包。
 */
export default function DappDeployEntry() {
  useEffect(() => {
    window.location.replace("/dapp/index.html");
  }, []);

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        background: "#f2f6fb",
        color: "#334155",
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: 14,
      }}
    >
      正在进入 BEP-20 部署页…
    </div>
  );
}
