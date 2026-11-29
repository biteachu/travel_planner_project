export function formatMoneyText(text: string) {
  // Format only currency-bearing numeric tokens; never dates, IDs or URLs.
  return text.replace(
    /(?<![\w/.,])\d{4,}(?:\.\d+)?(?=\s*(?:원|엔|달러|유로|리라|KRW\b|JPY\b|USD\b|EUR\b|TRY\b))/g,
    (value) => {
      const [whole, fraction] = value.split(".");
      return (
        whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") +
        (fraction === undefined ? "" : `.${fraction}`)
      );
    },
  );
}
