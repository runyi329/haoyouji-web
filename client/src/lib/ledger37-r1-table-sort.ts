export type R1SortDirection = 'asc' | 'desc';

export type R1TableSort = {
  field: string;
  direction: R1SortDirection;
};

/** A second double-click reverses the same column; a new column resets its default. */
export function nextR1TableSort(
  previous: R1TableSort | undefined,
  field: string,
  textColumn = false,
): R1TableSort {
  return {
    field,
    direction: previous && previous.field === field
      ? previous.direction === 'asc' ? 'desc' : 'asc'
      : textColumn ? 'asc' : 'desc',
  };
}

type DecimalValue = {
  negative: boolean;
  integer: string;
  fraction: string;
};

/** Accept only unformatted, non-exponential decimal strings, never Number values. */
function parseDecimal(value: string | null | undefined): DecimalValue | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;

  const negative = text.charAt(0) === '-';
  const unsigned = /^[+-]/.test(text) ? text.slice(1) : text;
  const parts = unsigned.split('.');
  const integer = parts[0].replace(/^0+/, '') || '0';
  const fraction = (parts[1] || '').replace(/0+$/, '');
  return {
    negative: negative && (integer !== '0' || fraction !== ''),
    integer,
    fraction,
  };
}

/** Compare normalized decimal magnitudes digit-by-digit without a precision limit. */
function compareDecimals(left: DecimalValue, right: DecimalValue): number {
  if (left.negative !== right.negative) return left.negative ? -1 : 1;

  let magnitude = 0;
  if (left.integer.length !== right.integer.length) {
    magnitude = left.integer.length < right.integer.length ? -1 : 1;
  } else if (left.integer !== right.integer) {
    magnitude = left.integer < right.integer ? -1 : 1;
  } else {
    const length = Math.max(left.fraction.length, right.fraction.length);
    for (let index = 0; index < length; index += 1) {
      const a = left.fraction.charAt(index) || '0';
      const b = right.fraction.charAt(index) || '0';
      if (a !== b) {
        magnitude = a < b ? -1 : 1;
        break;
      }
    }
  }
  return magnitude === 0 ? 0 : left.negative ? -magnitude : magnitude;
}

/** Returns null if either argument is unavailable or not an unformatted decimal. */
export function compareR1DecimalValues(
  left: string | null | undefined,
  right: string | null | undefined,
): number | null {
  const a = parseDecimal(left);
  const b = parseDecimal(right);
  return a === null || b === null ? null : compareDecimals(a, b);
}

/**
 * readValue must return the raw decimal string, not a rendered/rounded amount.
 * Missing values stay last in either direction; ties retain original input order.
 * The returned array is new, and row objects are neither cloned nor modified.
 */
export function sortR1TableRows<T>(
  rows: readonly T[],
  sort: R1TableSort | undefined,
  readValue: (row: T, field: string) => string | null | undefined,
  textFields: readonly string[] = [],
): T[] {
  if (!sort) return rows.slice();

  const textColumn = textFields.indexOf(sort.field) !== -1;
  const direction = sort.direction === 'asc' ? 1 : -1;
  const decorated = rows.map((row, index) => {
    const value = readValue(row, sort.field);
    return {
      row,
      index,
      text: textColumn && typeof value === 'string' && value.trim() !== ''
        ? value.trim() : null,
      decimal: textColumn ? null : parseDecimal(value),
    };
  });

  decorated.sort((left, right) => {
    const leftMissing = textColumn ? left.text === null : left.decimal === null;
    const rightMissing = textColumn ? right.text === null : right.decimal === null;
    // Do not reverse this branch: unavailable values must always stay at the end.
    if (leftMissing !== rightMissing) return leftMissing ? 1 : -1;
    if (leftMissing && rightMissing) return left.index - right.index;

    const compared = textColumn
      ? left.text!.localeCompare(right.text!, 'zh-CN', { numeric: true })
      : compareDecimals(left.decimal!, right.decimal!);
    return compared === 0 ? left.index - right.index : compared * direction;
  });
  return decorated.map(entry => entry.row);
}
