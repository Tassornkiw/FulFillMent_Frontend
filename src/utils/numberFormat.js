const moneyFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const quantityFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 3,
});

export const formatMoney = value => moneyFormatter.format(Number(value ?? 0));
export const formatQuantity = value => quantityFormatter.format(Number(value ?? 0));
