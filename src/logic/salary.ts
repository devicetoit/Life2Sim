import type { Person, ProjectData } from '../types';

export const grossAtAge = (inc: ProjectData['incomes'][number], personAge: number): number => {
    let gross = inc.amount;

    if (inc.peakAmount != null && inc.peakAge != null) {
        if (personAge <= inc.peakAge) {
            const totalYears = inc.peakAge - inc.startAge;
            const elapsed = personAge - inc.startAge;
            const ratio = totalYears > 0 ? elapsed / totalYears : 1;
            gross = inc.amount + (inc.peakAmount - inc.amount) * (1 - Math.pow(1 - ratio, 1.4));
        } else {
            const elapsedSincePeak = personAge - inc.peakAge;
            const plateauYears = 2;
            if (elapsedSincePeak <= plateauYears) {
                gross = inc.peakAmount;
            } else {
                const decayElapsed = elapsedSincePeak - plateauYears;
                gross = inc.peakAmount * Math.pow(1 - (inc.annualDecayRate ?? 0.005), decayElapsed);
            }
        }
    } else if (inc.annualGrowthRate) {
        const elapsed = personAge - inc.startAge;
        gross = gross * Math.pow(1 + inc.annualGrowthRate, elapsed);
    }

    return gross;
};

export function salaryAt(data: ProjectData, person: Person, year: number) {
    const age = year - person.birthYear;
    return data.incomes.reduce((sum, row) => row.personId === person.id && row.category === 'salary'
        && age >= row.startAge && age <= row.endAge ? sum + grossAtAge(row, age) : sum, 0);
}
