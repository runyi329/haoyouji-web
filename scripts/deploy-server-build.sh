#!/usr/bin/env bash
# 生产服务器本地构建（由 GitHub Actions 经 SSH 执行，脚本经标准输入传入）。
# 目的：不再从美国 Runner 跨洋传 30MB+ 构建产物；源码只传本次改动的文件，
# 服务器用本机 node_modules 构建，静态资源在同盘硬链接进 shared-assets。
# 输入（均由 Runner 预先放好）：
#   /tmp/haoyouji-src-$SHA.tgz     除 client/public 以外的源码（全量或增量）
#   /tmp/haoyouji-src-deleted.txt  增量模式下被删除的源码路径（可空）
#   /tmp/haoyouji-public-$SHA.tgz  client/public 的改动文件（增量；可省略）
#   /tmp/haoyouji-public-deleted.txt
#   /tmp/.haoyouji-{tushare,logistics,amap}.secret  各 Secret（仅标准输入写入）
# 环境变量：EXPECTED_SHA、FULL=1（全量源码）、LOCK_CHANGED=1（锁文件变化）。
# 任何一步失败都会在切换 dist 之前退出，线上版本不受影响。
set -euo pipefail
export PATH="$HOME/.local/bin:$PATH"
APP_DIR="${APP_DIR:-/home/ubuntu/haoyouji-web}"
RELEASES_DIR="$APP_DIR/releases"
RELEASE_DIR="$RELEASES_DIR/$EXPECTED_SHA"
SRC_CACHE="$APP_DIR/src-cache"
PUBLIC_CACHE="$APP_DIR/public-cache"
BUILD_DIR="$APP_DIR/build/$EXPECTED_SHA"
SHARED="$APP_DIR/shared-assets"
SRC_TGZ=/tmp/haoyouji-src-$EXPECTED_SHA.tgz
PUBLIC_TGZ=/tmp/haoyouji-public-$EXPECTED_SHA.tgz
START_TS=$(date +%s)
step() { echo "[$(( $(date +%s) - START_TS ))s] == $*"; }
cleanup() { rm -rf "$BUILD_DIR" "$SRC_TGZ" "$PUBLIC_TGZ" /tmp/.haoyouji-*.secret; }
# 退出码 42 = 需要补传 client/public 全量；43 = 服务器无源码缓存，需改传全量源码：均保留已上传的包以便重跑。
trap 'rc=$?; [ "$rc" = "42" ] || [ "$rc" = "43" ] || cleanup' EXIT

step "0. 环境检查"
node -v
if ! command -v pnpm >/dev/null 2>&1; then
  echo "安装 pnpm…"
  corepack enable --install-directory "$HOME/.local/bin" || npm install -g --prefix "$HOME/.local" pnpm
fi
pnpm -v
free -m | head -2
df -h "$APP_DIR" | tail -1

CURRENT_DIST="$(readlink -f "$APP_DIR/dist" 2>/dev/null || true)"

step "1. 更新源码缓存"
if [ "${FULL:-0}" != "1" ] && [ ! -f "$SRC_CACHE/package.json" ]; then
  # 旧部署方式未建立源码缓存：增量包无法作为全量种子，请 Runner 改传全量。
  echo "服务器暂无源码缓存，需要全量源码。"
  exit 43
fi
if [ "${FULL:-0}" = "1" ]; then
  rm -rf "$SRC_CACHE" && mkdir -p "$SRC_CACHE"
  tar -xzf "$SRC_TGZ" -C "$SRC_CACHE"
  echo "全量源码已解压。"
else
  if [ -s /tmp/haoyouji-src-deleted.txt ]; then
    while IFS= read -r p; do
      [ -n "$p" ] || continue
      case "$p" in /*|*..*) continue;; esac
      rm -f "$SRC_CACHE/$p"
    done < /tmp/haoyouji-src-deleted.txt
  fi
  tar -xzf "$SRC_TGZ" -C "$SRC_CACHE"
  echo "增量源码已应用（$(du -h "$SRC_TGZ" | cut -f1)）。"
fi
rm -f /tmp/haoyouji-src-deleted.txt

step "2. 更新 client/public 缓存"
# 线上 dist/public 由 Vite 从 client/public 完整复制而来：首次用它做种子，避免跨洋传 200MB+ 图片。
if [ ! -d "$PUBLIC_CACHE" ]; then
  mkdir -p "$PUBLIC_CACHE"
  if [ -n "$CURRENT_DIST" ] && [ -d "$CURRENT_DIST/public" ]; then
    cp -aln "$CURRENT_DIST/public/." "$PUBLIC_CACHE/" 2>/dev/null || true
    # 种子里的 assets 由本次构建重新生成，这里清掉。
    rm -rf "$PUBLIC_CACHE/assets"
    echo "client/public 缓存已用线上 dist/public 初始化。"
  fi
fi
if [ -s /tmp/haoyouji-public-deleted.txt ]; then
  while IFS= read -r p; do
    [ -n "$p" ] || continue
    case "$p" in /*|*..*) continue;; esac
    rm -f "$PUBLIC_CACHE/$p"
  done < /tmp/haoyouji-public-deleted.txt
fi
if [ -s "$PUBLIC_TGZ" ]; then
  tar -xzf "$PUBLIC_TGZ" -C "$PUBLIC_CACHE"
  echo "client/public 改动已应用（$(du -h "$PUBLIC_TGZ" | cut -f1)）。"
fi
if [ "${PUBLIC_FULL:-0}" = "1" ] && [ -s "$PUBLIC_TGZ" ]; then
  tar -xzf "$PUBLIC_TGZ" -C "$PUBLIC_CACHE" --strip-components=2
  echo "client/public 全量已补传（$(du -h "$PUBLIC_TGZ" | cut -f1)）。"
fi
# 全量源码模式下 client/public 只发清单：种子来自线上 dist/public。
# 若有清单里有、缓存里没有的文件（上次部署后新增），以退出码 42 请 Runner 补传全量 public。
if [ "${FULL:-0}" = "1" ] && [ "${PUBLIC_FULL:-0}" != "1" ] && [ -s /tmp/haoyouji-public-manifest.txt ]; then
  MISSING=$(while IFS= read -r p; do [ -n "$p" ] && [ ! -e "$PUBLIC_CACHE/$p" ] && printf '%s\n' "$p"; done < /tmp/haoyouji-public-manifest.txt | wc -l) || true
  if [ "$MISSING" -gt 0 ]; then
    echo "client/public 缓存缺少 ${MISSING} 个文件，需要补传全量。" >&2
    exit 42
  fi
fi

step "3. 准备构建目录"
rm -rf "$BUILD_DIR" && mkdir -p "$BUILD_DIR/client"
cp -al "$SRC_CACHE/." "$BUILD_DIR/"
rm -rf "$BUILD_DIR/client/public"
ln -s "$PUBLIC_CACHE" "$BUILD_DIR/client/public"
if [ "${LOCK_CHANGED:-0}" = "1" ]; then
  echo "锁文件变化，服务器安装依赖…"
  (cd "$BUILD_DIR" && CI=1 pnpm install --frozen-lockfile --prefer-offline)
else
  echo "锁文件未变化，复用生产依赖（硬链接）…"
  cp -al "$APP_DIR/node_modules" "$BUILD_DIR/node_modules"
fi

step "4. 构建"
if [ "$(free -m | awk 'NR==3{print $2+0}')" = "0" ]; then
  echo "服务器无 swap，创建 4G swapfile 防止构建内存峰值卡死…"
  sudo fallocate -l 4G /swapfile-haoyouji 2>/dev/null || sudo dd if=/dev/zero of=/swapfile-haoyouji bs=1M count=4096 status=none
  sudo chmod 600 /swapfile-haoyouji
  sudo mkswap /swapfile-haoyouji >/dev/null
  sudo swapon /swapfile-haoyouji
fi
free -m | head -3
set +e
(cd "$BUILD_DIR" && export NODE_OPTIONS="--max-old-space-size=4096" && pnpm run build) > "$BUILD_DIR/build.log" 2>&1 &
BUILD_PID=$!
( while kill -0 "$BUILD_PID" 2>/dev/null; do
    sleep 30
    kill -0 "$BUILD_PID" 2>/dev/null && echo "[$(date +%H:%M:%S)] 构建运行中：可用内存 $(free -m | awk 'NR==2{print $7}')MB，日志最后一行：$(tail -n 1 "$BUILD_DIR/build.log" | cut -c1-120)"
  done ) &
WATCH_PID=$!
wait "$BUILD_PID"; BUILD_RC=$?
kill "$WATCH_PID" 2>/dev/null || true
wait "$WATCH_PID" 2>/dev/null || true
set -e
tail -n 30 "$BUILD_DIR/build.log"
if [ "$BUILD_RC" != "0" ]; then echo "构建失败（退出码 $BUILD_RC）"; exit "$BUILD_RC"; fi
test -f "$BUILD_DIR/dist/index.js"
test -f "$BUILD_DIR/dist/public/index.html"
(cd "$BUILD_DIR" && pnpm exec esbuild scripts/miban-runtime-preflight-entry.ts --platform=node --packages=external --bundle --format=cjs --outfile=dist/miban-runtime-preflight.cjs)
cp "$BUILD_DIR/scripts/miban-architecture-d08-manifest.json" "$BUILD_DIR/dist/"
(cd "$BUILD_DIR" && node scripts/create-deribit-dns-bootstrap.mjs dist/deribit-dns-bootstrap.json)

step "5. 组装发布目录"
mkdir -p "$RELEASE_DIR" "$APP_DIR/server" "$SHARED"
RSYNC_LINK=()
if [ -n "$CURRENT_DIST" ] && [ -d "$CURRENT_DIST/public" ]; then
  RSYNC_LINK=(--link-dest="$CURRENT_DIST")
fi
# 同盘 rsync：内容相同的文件直接硬链接到上一版，只有本次变化的文件才落盘复制。
rsync -a --checksum --exclude=/public/assets/ "${RSYNC_LINK[@]}" "$BUILD_DIR/dist/" "$RELEASE_DIR/"

step "6. 静态资源进共享目录（硬链接）"
( cd "$BUILD_DIR/dist/public/assets" && find . -type f | while IFS= read -r f; do
    f="${f#./}"
    if [ ! -e "$SHARED/$f" ]; then
      mkdir -p "$SHARED/$(dirname "$f")"
      ln "$BUILD_DIR/dist/public/assets/$f" "$SHARED/$f" 2>/dev/null || cp -p "$BUILD_DIR/dist/public/assets/$f" "$SHARED/$f"
    fi
  done )
LOCAL_COUNT=$(cd "$BUILD_DIR/dist/public/assets" && find . -type f | wc -l)
rm -rf "$RELEASE_DIR/public/assets"
ln -s "$SHARED" "$RELEASE_DIR/public/assets"
if ! (cd "$BUILD_DIR/dist/public/assets" && find . -type f) | while IFS= read -r f; do [ -e "$RELEASE_DIR/public/assets/${f#./}" ] || { echo "缺少 $f"; exit 1; }; done; then
  echo "共享资源校验失败" >&2; exit 1
fi
RELEASE_ENTRY="$(grep -oE '/assets/[^" ]+\.js' "$RELEASE_DIR/public/index.html" | head -n 1)"
if [ -z "$RELEASE_ENTRY" ] || [ ! -s "$RELEASE_DIR/public${RELEASE_ENTRY}" ]; then
  echo "共享静态资源缺少入口脚本，停止发布。" >&2; exit 1
fi
echo "入口脚本已就绪：${RELEASE_ENTRY}（本次产物 ${LOCAL_COUNT} 个文件）"

step "7. 发布辅助脚本与环境配置"
cd "$BUILD_DIR/scripts"
cp -p configure-tushare-env.py configure-amap-env.py prepare-miban-supplier-deploy.cjs \
      configure-miban-logistics-env.py prepare-miban-logistics-deploy.cjs prepare-miban-runtime-deploy.cjs \
      miban-deploy-rollback.sh prune-shared-assets.py "$RELEASE_DIR/"
cp -p "$BUILD_DIR/server/git-log.json" "$APP_DIR/server/git-log.json"
cp -p "$BUILD_DIR/nginx.conf" "$APP_DIR/nginx.conf"
cp -p "$BUILD_DIR/package.json" "$APP_DIR/package.json"
# Secret只经标准输入进入配置器；不进入命令行、源码或部署日志。
if [ -s /tmp/.haoyouji-tushare.secret ]; then python3 "$RELEASE_DIR/configure-tushare-env.py" "$APP_DIR/.env" < /tmp/.haoyouji-tushare.secret; fi
if [ -s /tmp/.haoyouji-logistics.secret ]; then python3 "$RELEASE_DIR/configure-miban-logistics-env.py" "$APP_DIR/.env" < /tmp/.haoyouji-logistics.secret; fi
if [ -s /tmp/.haoyouji-amap.secret ]; then python3 "$RELEASE_DIR/configure-amap-env.py" "$APP_DIR/.env" < /tmp/.haoyouji-amap.secret; fi
rm -f /tmp/.haoyouji-*.secret

if [ "${LOCK_CHANGED:-0}" = "1" ]; then
  echo "替换生产依赖…"
  rm -rf "$APP_DIR/node_modules.old"
  [ -d "$APP_DIR/node_modules" ] && mv "$APP_DIR/node_modules" "$APP_DIR/node_modules.old"
  mv "$BUILD_DIR/node_modules" "$APP_DIR/node_modules"
  rm -rf "$APP_DIR/node_modules.old"
  cp -p "$BUILD_DIR/pnpm-lock.yaml" "$APP_DIR/pnpm-lock.yaml"
fi
echo "DEPLOY_BUILD_OK SHA=$EXPECTED_SHA 用时 $(( $(date +%s) - START_TS )) 秒"
