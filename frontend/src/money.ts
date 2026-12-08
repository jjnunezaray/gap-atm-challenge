export function validateAmount(value: string): string | null {
  if (
    value !== value.trim() ||
    !/^[0-9]{1,9}(?:\.[0-9]{1,2})?$/.test(value) ||
    !/[1-9]/.test(value)
  ) {
    return 'Enter an amount from 0.01 to 999999999.99 with at most two decimal places. Use a decimal point and no separators.';
  }

  return null;
}

// The API returns fixed-point strings. Formatting never converts money to a JS number.
export function formatMoney(value: string): string {
  if (!/^[0-9]{1,9}\.[0-9]{2}$/.test(value) || value !== value.trim()) {
    throw new Error('The server returned an invalid monetary amount.');
  }

  const [whole, fraction] = value.split('.');
  return `$${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction}`;
}
