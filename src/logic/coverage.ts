import type { Income, Person, ProjectData } from '../types';
import { dependentIncomeLimitYen } from '../rules/retireeInsurance';
import { AGE_LIMITS, paysNationalPension } from '../rules/socialInsurance';
import { salaryAt } from './salary';

type Couple = Person & { relation: 'self' | 'spouse' };
export const isCouple = (person?: Person): person is Couple => person?.relation === 'self' || person?.relation === 'spouse';

// Registered public pensions of the couple are ignored while this is on.
export const estimatesPension = (data: ProjectData) => data.settings.policy?.publicPensionAutoCalculationEnabled !== false;

export const ignoresIncome = (data: ProjectData, row: Income) => row.category === 'public_pension'
    && estimatesPension(data) && isCouple(data.people.find(p => p.id === row.personId));

// Older files keep their manual premiums until the user turns the estimate on.
export const estimatesCoverage = (data: ProjectData) => data.settings.policy?.autoNonEmployeeInsuranceEnabled === true;

export const isDead = ({ settings }: ProjectData, person: Person, year: number) =>
    person.relation === 'self' && !!settings.deathAge && year - person.birthYear >= settings.deathAge;

function partnerOf(data: ProjectData, person: Person, year: number) {
    const relation = person.relation === 'self' ? 'spouse' : person.relation === 'spouse' ? 'self' : undefined;
    return data.people.find(p => p.relation === relation && p.birthYear <= year && !isDead(data, p, year));
}

const fullyInsured = (salary: number) => salary * 10000 >= dependentIncomeLimitYen(0);

function canDepend(data: ProjectData, person: Person, year: number, income: number, limit: number) {
    const partner = partnerOf(data, person, year);
    if (!partner) return undefined;
    const supporting = salaryAt(data, partner, year);
    return fullyInsured(supporting) && income * 10000 < limit && income <= supporting / 2 ? partner : undefined;
}

function isEmployee(data: ProjectData, person: Person, year: number) {
    const salary = salaryAt(data, person, year);
    return fullyInsured(salary) || (salary > 0 && !canDepend(data, person, year, salary, dependentIncomeLimitYen(0)));
}

export function pensionClass(data: ProjectData, person: Person, year: number): 'employee' | 'dependent' | 'national' | 'none' {
    const age = year - person.birthYear;
    const { policy } = data.settings;
    if (policy?.socialInsuranceModel === 'national') {
        return paysNationalPension(age, policy) ? 'national' : 'none';
    }
    if (isEmployee(data, person, year)) return age < AGE_LIMITS.employeePension ? 'employee' : 'none';
    if (age < AGE_LIMITS.dependentSpouseFrom || age >= AGE_LIMITS.dependentSpouseUntil) return 'none';
    const partner = canDepend(data, person, year, salaryAt(data, person, year), dependentIncomeLimitYen(age));
    return partner && year - partner.birthYear < AGE_LIMITS.supporterUntil ? 'dependent' : 'national';
}

// income is the gross annual amount including pensions, in ten thousand yen.
export function healthClass(data: ProjectData, person: Person, year: number, income: number): 'employee' | 'dependent' | 'national' | 'elderly' {
    const age = year - person.birthYear;
    if (age >= AGE_LIMITS.elderlyMedical) return 'elderly';
    if (data.settings.policy?.socialInsuranceModel === 'national') return 'national';
    if (isEmployee(data, person, year)) return 'employee';
    const partner = canDepend(data, person, year, income, dependentIncomeLimitYen(age));
    return partner && year - partner.birthYear < AGE_LIMITS.elderlyMedical ? 'dependent' : 'national';
}
