type Phase2ValidationResult<T> =
  | { success: true; data: T }
  | { success: false; error: { issues: Array<{ message: string }> } };
/** Zod custom monetary refinements can throw on a malformed string. Keep this a visible validation failure, not an unhandled async event. */
export function phase2SafeParse<T>(
  schema: { safeParse(input: unknown): Phase2ValidationResult<T> },
  input: unknown
): Phase2ValidationResult<T> {
  try {
    return schema.safeParse(input);
  } catch (reason) {
    return {
      success: false,
      error: {
        issues: [
          {
            message:
              reason instanceof Error
                ? reason.message
                : "输入校验失败，请核对字段。",
          },
        ],
      },
    };
  }
}
