import type { EducationPlan, Person } from '../types';
import { costsWithoutStages } from '../rules/education';

export const educationTotal = ({ stages, totalAmountOverride }: EducationPlan) => stages?.length
    ? stages.reduce((sum, stage) => sum + (stage.totalAmount ?? 0), 0)
    : totalAmountOverride ?? costsWithoutStages.reduce((sum, item) => sum + item.amount, 0);

// Costs by child age. Stages spread their total evenly over whole years.
function costsByAge(plan: EducationPlan) {
    if (plan.stages?.length) return plan.stages.flatMap(stage => {
        const start = Math.floor(stage.startAge);
        const years = Math.max(start, Math.floor(stage.endAge)) - start + 1;
        return Array.from({ length: years }, (_, i) => ({ age: start + i, amount: (stage.totalAmount ?? 0) / years }));
    });
    const scale = educationTotal(plan) / educationTotal({ childId: plan.childId });
    return costsWithoutStages.map(({ age, amount }) => ({ age, amount: amount * scale }));
}

export function calculateEducationCosts(plans: EducationPlan[], people: Person[]) {
    const byYear: Record<number, number> = {};
    for (const plan of plans) {
        const child = people.find(p => p.id === plan.childId && p.relation === 'child');
        if (!child) continue;
        for (const { age, amount } of costsByAge(plan)) {
            byYear[child.birthYear + age] = (byYear[child.birthYear + age] ?? 0) + amount;
        }
    }
    return byYear;
}
