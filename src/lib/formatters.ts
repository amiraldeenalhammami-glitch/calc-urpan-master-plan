/**
 * Formatting utilities for Urban Studies App
 * Ensures professional display of financial and geometric data
 */

/**
 * Formats financial values (Cost, Profit, etc.)
 * >= 1M: 2.54 M
 * >= 1K: 450.5 K
 * < 1K: Standard toLocaleString
 */
export const formatFinance = (val: number): string => {
  if (isNaN(val)) return '---';
  if (val >= 1_000_000) {
    return `${(val / 1_000_000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} مليون`;
  }
  if (val >= 1_000) {
    return `${(val / 1_000).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ألف`;
  }
  return val.toLocaleString();
};

/**
 * Formats area values
 * >= 10,000 m2: 1.20 هكتار
 * < 10,000 m2: Standard m2
 */
export const formatArea = (val: number): string => {
  if (isNaN(val)) return '---';
  if (val >= 10_000) {
    return `${(val / 10_000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} هكتار`;
  }
  return `${val.toLocaleString()} م²`;
};

/**
 * Formats length values
 * >= 1,000 m: 1.20 كم
 * < 1,000 m: Standard m
 */
export const formatLength = (val: number): string => {
  if (isNaN(val)) return '---';
  if (val >= 1_000) {
    return `${(val / 1_000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} كم`;
  }
  return `${val.toLocaleString()} م`;
};

/**
 * Standard number formatter for percentages or general counts
 */
export const formatNumber = (val: number, decimals: number = 0): string => {
  if (isNaN(val)) return '---';
  return val.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
};
