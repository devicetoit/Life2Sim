import type { Person, EducationTemplate, EducationPlan, EducationStage } from '../types';

// Create a map of Education Costs by Year (based on Child's age)
export const calculateEducationCosts = (
    plans: EducationPlan[],
    templates: Record<string, EducationTemplate>,
    children: Person[]
): Record<number, number> => {
    const costsByYear: Record<number, number> = {};

    plans.forEach(plan => {
        const child = children.find(p => p.id === plan.childId && p.relation === 'child');
        if (!child) return;

        if (plan.stages && plan.stages.length > 0) {
            plan.stages.forEach((stage: EducationStage) => {
                const startAge = Math.floor(stage.startAge);
                const endAge = Math.max(startAge, Math.floor(stage.endAge));
                const yearCount = Math.max(1, endAge - startAge + 1);
                const annualAmount = (stage.totalAmount || 0) / yearCount;
                for (let targetAge = startAge; targetAge <= endAge; targetAge += 1) {
                    const targetYear = child.birthYear + targetAge;
                    costsByYear[targetYear] = (costsByYear[targetYear] || 0) + annualAmount;
                }
            });
            return;
        }

        const templateName = plan.templateName || 'default';
        const template = Array.isArray(templates[templateName]?.yearlyCosts) ? templates[templateName] : templates.default;
        if (!template) return;

        // Calculate scaling factor
        let scale = 1.0;
        if (plan.totalAmountOverride !== undefined) {
            const templateTotal = template.yearlyCosts.reduce((sum: number, item: { amount: number }) => sum + item.amount, 0);
            if (templateTotal > 0) {
                scale = plan.totalAmountOverride / templateTotal;
            }
        }

        template.yearlyCosts.forEach((item: { age: number, amount: number }) => {
            const age = item.age;
            // Child's age = currentYear - birthYear
            // Year when child is `age` => birthYear + age
            const targetYear = child.birthYear + age;

            const cost = item.amount * scale;
            costsByYear[targetYear] = (costsByYear[targetYear] || 0) + cost;
        });
    });

    return costsByYear;
};


export const educationTemplates: Record<string, EducationTemplate> = {
    // DEFAULT TEMPLATES (Can be moved to constant)
    'default': {
        name: 'default',
        yearlyCosts: [
            { age: 4, amount: 40 }, { age: 5, amount: 40 }, // Kindergarten
            { age: 7, amount: 30 }, { age: 8, amount: 30 }, { age: 9, amount: 30 }, { age: 10, amount: 30 }, { age: 11, amount: 30 }, { age: 12, amount: 30 }, // Elementary
            { age: 13, amount: 50 }, { age: 14, amount: 50 }, { age: 15, amount: 80 }, // Junior High (+ Exam)
            { age: 16, amount: 60 }, { age: 17, amount: 60 }, { age: 18, amount: 100 }, // High (+ Exam)
            { age: 19, amount: 150 }, { age: 20, amount: 150 }, { age: 21, amount: 150 }, { age: 22, amount: 150 } // University
        ]
    }
};

