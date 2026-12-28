#!/usr/bin/env python3
"""为"服务器本地构建"准备源码增量包（在 GitHub Runner 的仓库工作区运行）。

用法：prepare-deploy-source-bundle.py <当前提交SHA> <上一版SHA或空> <输出目录>
输出（输出目录下）：
  src-<SHA>.tgz      除 client/public 外的源码（全量或增量），路径相对仓库根
  public-<SHA>.tgz   client/public 的改动文件，路径相对 client/public（可为空文件）
  src-deleted.txt    client/public 以外被删除的文件
  public-deleted.txt client/public 下被删除的文件（相对 client/public）
  mode.txt           full / incremental

不打包 client/dist-test、.git-rewrite、backups（构建不需要，dist-test 有 53MB），
以及仓库根目录的设计原图（ai_travel_*.png 等，约 90MB）和 *.sql 数据备份：均不参与构建。
client/public（约 228MB 图片）在服务器上以线上 dist/public 为种子，只补改动文件。
"""
import os
import subprocess
import sys
import re
import tarfile

MAX_CHANGED = 4000
NOT_NEEDED_RE = re.compile(
    r"^(client/dist-test/|\.git-rewrite/|backups/|[^/]+\.(png|jpe?g|webp|gif)$|.*\.sql$|.*\.sql/)"
)
PUBLIC_PREFIX = "client/public/"


def not_needed(path):
    return bool(NOT_NEEDED_RE.match(path))


def git(*args):
    return subprocess.run(["git", *args], check=True, stdout=subprocess.PIPE).stdout


def split_z(data):
    return [p.decode("utf-8", "surrogateescape") for p in data.split(b"\0") if p]


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    sha, prev, outdir = sys.argv[1], sys.argv[2].strip(), sys.argv[3]
    os.makedirs(outdir, exist_ok=True)

    full = not prev
    if prev:
        try:
            changed = split_z(git("diff", "--name-only", "-z", "--diff-filter=d", prev, sha))
            deleted = split_z(git("diff", "--name-only", "-z", "--diff-filter=D", prev, sha))
        except subprocess.CalledProcessError:
            full, changed, deleted = True, [], []
        if len(changed) > MAX_CHANGED:
            full = True
    if full:
        changed = split_z(git("ls-files", "-z"))
        deleted = []
        public_manifest = split_z(git("ls-files", "-z", PUBLIC_PREFIX))
        changed = [p for p in changed if not p.startswith(PUBLIC_PREFIX)]

    src_deleted, pub_deleted, src_files, pub_files = [], [], [], []
    for p in deleted:
        if p.startswith(PUBLIC_PREFIX):
            pub_deleted.append(p[len(PUBLIC_PREFIX):])
        elif not not_needed(p):
            src_deleted.append(p)
    for p in changed:
        if not_needed(p):
            continue
        if p.startswith(PUBLIC_PREFIX):
            rel = p[len(PUBLIC_PREFIX):]
            if os.path.isfile(p):
                pub_files.append(rel)
            else:
                src_deleted.append(p)  # 类型变化（如目录→文件）：让服务器旧副本不残留
        elif os.path.isfile(p):
            src_files.append(p)
        else:
            src_deleted.append(p)

    src_tgz = os.path.join(outdir, f"src-{sha}.tgz")
    pub_tgz = os.path.join(outdir, f"public-{sha}.tgz")
    with tarfile.open(src_tgz, "w:gz") as tar:
        for p in src_files:
            tar.add(p, arcname=p)
    with tarfile.open(pub_tgz, "w:gz") as tar:
        for p in pub_files:
            tar.add(PUBLIC_PREFIX + p, arcname=p)

    for name, items in (("src-deleted.txt", src_deleted), ("public-deleted.txt", pub_deleted)):
        with open(os.path.join(outdir, name), "w", encoding="utf-8", errors="surrogateescape") as f:
            f.writelines(i + "\n" for i in items)
    with open(os.path.join(outdir, "mode.txt"), "w") as f:
        f.write("full" if full else "incremental")
    if full:
        # 全量模式下 client/public 不传：服务器用线上 dist/public 做种子。
        # 只发清单，服务器发现缺失文件（上次部署后新加、且不在种子里的）会要求补传。
        with open(os.path.join(outdir, "public-manifest.txt"), "w", encoding="utf-8", errors="surrogateescape") as f:
            f.writelines(p[len(PUBLIC_PREFIX):] + "\n" for p in public_manifest)

    def size(p):
        return os.path.getsize(p) / 1048576

    print(f"打包模式：{'全量' if full else '增量'}；源码 {len(src_files)} 个文件 {size(src_tgz):.1f}MB，"
          f"public {len(pub_files)} 个文件 {size(pub_tgz):.1f}MB，删除源码 {len(src_deleted)}、public {len(pub_deleted)}。")


if __name__ == "__main__":
    main()
