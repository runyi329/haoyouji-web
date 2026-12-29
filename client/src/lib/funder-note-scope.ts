/**
 * 共享备注合并显示后，服务端给每条备注附 _scope 标记来源：
 * "main" = 主订单备注，"participant" = 参与者（联合订单某一段）个人备注。
 *
 * 保存时只提交当前作用域内的条目和本次新增的条目（无 _scope），
 * 另一个作用域的备注保持不动，避免一次保存覆盖或复制对方添加的备注。
 */
export type FunderNoteScope = "main" | "participant";

export function funderNoteScope(participantUserId?: number | string | null): FunderNoteScope {
  return participantUserId ? "participant" : "main";
}

export function selectFunderNotesForScope<T extends { _scope?: string }>(
  notes: T[],
  scope: FunderNoteScope
): Omit<T, "_scope">[] {
  const selected: Omit<T, "_scope">[] = [];
  for (const note of notes) {
    if (note._scope && note._scope !== scope) continue;
    const { _scope: _ignored, ...rest } = note;
    selected.push(rest);
  }
  return selected;
}

/** 保存接口返回 mergedPublicNote（主订单 + 全部参与者合并视图），优先用于回显。 */
export function resolveSavedFunderNote(
  saved: { publicNote?: string | null; mergedPublicNote?: string | null } | null | undefined
): string {
  return saved?.mergedPublicNote || saved?.publicNote || "";
}
