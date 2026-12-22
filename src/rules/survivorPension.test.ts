import { expect, it } from 'vitest';
import { basicSurvivorPension, continuedSuspension, survivorPension } from './survivorPension';

type Input = Parameters<typeof survivorPension>[0];
const deceased = { employee: 60, employeeMonths: 300, qualifyingMonths: 300, insured: true };
const wife = { birthYear: 1980, female: true, incomeIn: () => 0, salaryAtDeath: 0, ownPension: 0, ownEmployeePension: 0 };
const pay = (patch: Partial<Input>) => survivorPension({ year: 2026, deathYear: 2026, childBirthYears: [], deceased, spouse: wife, ...patch });

it('adds children to the basic pension, and evens out the third child from 2028', () => {
    expect(basicSurvivorPension(2026, 3, true)).toBeCloseTo(84.73 + 24.38 * 2 + 8.13);
    expect(basicSurvivorPension(2026, 1, false)).toBeCloseTo(84.73);
    expect(basicSurvivorPension(2028, 3, true)).toBeCloseTo(84.73 + 29.25 * 3);
});

it('counts at least 300 months only for a death while insured', () => {
    const short = { employee: 12, employeeMonths: 60, qualifyingMonths: 60, insured: true };
    expect(pay({ childBirthYears: [2020], deceased: short })).toBeCloseTo(84.73 + 24.38 + 60 * 0.75);
    expect(pay({ deceased: { ...short, insured: false } })).toBe(0);
});

it('pays a middle-aged widow the addition until 65, reduced for later deaths', () => {
    expect(pay({ year: 2030 })).toBeCloseTo(45 + 63.55);
    expect(pay({ year: 2045 })).toBeCloseTo(45);
    expect(pay({ year: 2028, deathYear: 2028 })).toBeCloseTo(45 + 63.55 * 25 / 26);
});

it('keeps the current rules for a husband who dies before 2028', () => {
    const husband = { ...wife, female: false };
    expect(pay({ year: 2045, spouse: husband })).toBe(0);
    const older = { ...husband, birthYear: 1970 };
    expect(pay({ year: 2029, spouse: older })).toBe(0);
    expect(pay({ year: 2030, spouse: older })).toBeCloseTo(45);
});

it('withholds a third, then half, of the income above the exemption limits', () => {
    expect([67, 97, 168, 268].map(continuedSuspension)).toEqual([0, 10, 101 / 3, 101 / 3 + 50].map(n => expect.closeTo(n)));
});

it('limits payments to five years after the reform, then tapers with income', () => {
    const husband = { ...wife, female: false };
    const at = (year: number, income = 0) => pay({ year, deathYear: 2030, spouse: { ...husband, incomeIn: () => income } });
    expect(at(2034, 500)).toBeCloseTo(60);
    expect(at(2035)).toBeCloseTo(60);
    expect(at(2035, 97)).toBeCloseTo(50);
    expect(at(2035, 300)).toBe(0);
    expect(at(2045)).toBe(0);
    // Women born before 2 April 1989 keep the lifetime pension.
    expect(pay({ year: 2050, deathYear: 2030 })).toBeCloseTo(45);
    expect(pay({ year: 2055, deathYear: 2030, spouse: { ...wife, birthYear: 1989 } })).toBe(0);
});

it('ends the right after two years of full suspension', () => {
    const until = (last: number) => ({ ...wife, female: false, incomeIn: (y: number) => y <= last ? 500 : 0 });
    // Income falls from 2035 or 2036; payments first suspended in 2035.
    expect(pay({ year: 2036, deathYear: 2030, spouse: until(2034) })).toBeCloseTo(60);
    expect(pay({ year: 2037, deathYear: 2030, spouse: until(2035) })).toBe(0);
});

it('starts the five years when the youngest child turns 19', () => {
    const spouse = { ...wife, female: false, incomeIn: () => 500 };
    const at = (year: number, birthYear = 1980) => pay({ year, deathYear: 2030, childBirthYears: [2020], spouse: { ...spouse, birthYear } });
    expect(at(2038)).toBeCloseTo(84.73 + 29.25 + 45);
    expect(at(2039)).toBeCloseTo(60);
    expect(at(2044)).toBe(0);
    // At 60 or older when the child ages out: no extra quarter and no income test.
    expect(at(2039, 1977)).toBeCloseTo(45);
});

it('offsets the survivor pension against the own employee pension from 65', () => {
    const spouse = { ...wife, birthYear: 1955, ownPension: 114, ownEmployeePension: 30 };
    expect(pay({ spouse })).toBeCloseTo(60 / 2 + 30 / 2 - 30);
    expect(pay({ spouse: { ...spouse, ownEmployeePension: 60 } })).toBe(0);
    expect(pay({ spouse: { ...spouse, ownEmployeePension: 0 } })).toBeCloseTo(45);
});
