/** Fees are small numbers: 0.03%, 0.0945%, 0.57%. */
export const feePct = (ratio: number) =>
  ratio >= 0.001 ? `${(ratio * 100).toFixed(2)}%` : `${(ratio * 100).toFixed(4).replace(/(\.\d\d\d*?)0+$/, "$1")}%`;
