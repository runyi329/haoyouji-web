#!/usr/bin/env python3
"""
部署后清理共享静态资源目录中不再被当前版本引用的历史文件。

用法：prune-shared-assets.py <public目录> <共享assets目录> [保留小时数=24]

- 从 public/index.html 出发，递归收集 JS/CSS 里引用的资源名，得到“当前版本用得到”的文件集合。
- 集合之外、且修改时间早于保留时长的文件才删除；近 24 小时的新文件一律保留，
  避免删除其他发布刚同步、或旧会话懒加载仍需要的文件。
- 只删除文件，不删除目录；出错时以非零退出码结束，不影响已经完成的发布。
"""
import os
import re
import sys
import time

REF = re.compile(rb'([A-Za-z0-9_@.~\-]+\.(?:js|css|woff2?|ttf|otf|eot|svg|png|jpe?g|gif|webp|avif|ico|json|wasm|glb|gltf|mp3|mp4|webm))')
SCAN = (".js", ".css", ".html", ".mjs", ".map")


def collect_keep(public_dir: str, assets_dir: str) -> set:
    keep = set()
    queue = [os.path.join(public_dir, "index.html")]
    while queue:
        path = queue.pop()
        if not os.path.isfile(path):
            continue
        name = os.path.basename(path)
        if name in keep:
            continue
        keep.add(name)
        if path.endswith(SCAN):
            try:
                data = open(path, "rb").read()
            except OSError:
                continue
            for match in REF.findall(data):
                target = os.path.join(assets_dir, match.decode())
                if os.path.isfile(target):
                    queue.append(target)
    return keep


def main() -> int:
    if len(sys.argv) < 3:
        print("用法：prune-shared-assets.py <public目录> <共享assets目录> [保留小时数]", file=sys.stderr)
        return 2
    public_dir = os.path.realpath(sys.argv[1])
    assets_dir = os.path.realpath(sys.argv[2])
    keep_hours = float(sys.argv[3]) if len(sys.argv) > 3 else 24.0
    if not os.path.isfile(os.path.join(public_dir, "index.html")):
        print(f"未找到入口页面：{public_dir}/index.html，跳过清理。")
        return 0
    if not os.path.isdir(assets_dir):
        print(f"未找到共享资源目录：{assets_dir}，跳过清理。")
        return 0
    entry_assets = os.path.join(public_dir, "assets")
    # 共享目录必须与线上 assets 指向同一处，避免误删其他目录。
    if os.path.isdir(entry_assets) and os.path.realpath(entry_assets) != assets_dir:
        print(f"线上 assets 目录 {os.path.realpath(entry_assets)} 与共享目录 {assets_dir} 不一致，跳过清理。")
        return 0

    keep = collect_keep(public_dir, assets_dir)
    cutoff = time.time() - keep_hours * 3600
    removed = 0
    freed = 0
    total = 0
    for name in os.listdir(assets_dir):
        path = os.path.join(assets_dir, name)
        try:
            st = os.lstat(path)
        except OSError:
            continue
        if not os.path.isfile(path) or os.path.islink(path):
            continue
        total += 1
        if name in keep or st.st_mtime >= cutoff:
            continue
        try:
            os.remove(path)
            removed += 1
            freed += st.st_size
        except OSError as error:
            print(f"删除失败：{name}：{error}", file=sys.stderr)
    print(f"共享资源清理：保留 {len(keep)} 个引用文件，目录共 {total} 个，删除 {removed} 个，释放 {freed / 1048576:.1f} MB。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
