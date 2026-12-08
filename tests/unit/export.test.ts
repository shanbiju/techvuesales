import { describe, expect, it } from 'vitest';
import { sanitizeSpreadsheetCell } from '@/utils/export';

describe('Spreadsheet Formula Injection Protection', () => {
  it('neutralizes cells starting with =, +, -, @, tab, or CR', () => {
    expect(sanitizeSpreadsheetCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(sanitizeSpreadsheetCell('+123456')).toBe("'+123456");
    expect(sanitizeSpreadsheetCell('-100')).toBe("'-100");
    expect(sanitizeSpreadsheetCell('@cmd')).toBe("'@cmd");
    expect(sanitizeSpreadsheetCell('\tcmd')).toBe("'\tcmd");
    expect(sanitizeSpreadsheetCell('Normal Text')).toBe('Normal Text');
    expect(sanitizeSpreadsheetCell(null)).toBe('');
  });
});
