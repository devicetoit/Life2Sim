// Rows are ordered by date and apply from the calendar year in which they start.
export const inForce = <T extends { effective_from: string }>(rows: T[], year: number) =>
    rows.filter(row => Number(row.effective_from.slice(0, 4)) <= year).at(-1) ?? rows[0];

// Months of the year during which a rule that starts in the given month (YYYY-MM) applies.
export function monthsInForce(year: number, from: string) {
    const [startYear, month] = from.split('-').map(Number);
    return year < startYear ? 0 : year === startYear ? 13 - month : 12;
}
