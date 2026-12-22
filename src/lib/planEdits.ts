import type { Asset, Housing, Person, ProjectData, SimulationSettings } from '../types';
import { initialData } from '../store/initialData';
import { accountType } from '../logic/portfolio';

export const newId = () => crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-');

export function removePerson(data: ProjectData, id: string) {
    const person = data.people.find(p => p.id === id);
    if (!person || person.relation === 'self') return data;
    return {
        ...data,
        people: data.people.filter(p => p.id !== id),
        incomes: data.incomes.filter(row => row.personId !== id),
        personalFixedCosts: data.personalFixedCosts
            .filter(row => row.target === 'family' || row.personId !== id)
            .map(row => row.personId === id ? { ...row, personId: undefined } : row),
        educationPlans: data.educationPlans.filter(row => row.childId !== id)
    };
}

export function updateAsset(data: ProjectData, id: string, next?: Asset): ProjectData {
    const current = data.assets.find(a => a.id === id);
    if (!current) return data;
    if (current.type === 'cash' && next?.type !== 'cash' && !data.assets.some(a => a.id !== id && a.type === 'cash')) {
        return data;
    }
    if (!next) return {
        ...data, assets: data.assets.filter(a => a.id !== id),
        contributions: data.contributions.filter(c => c.assetId !== id).map(c =>
            c.targetAssetIdAfterEnd === id ? { ...c, targetAssetIdAfterEnd: undefined } : c)
    };
    return {
        ...data,
        assets: data.assets.map(asset => asset.id === id ? next : asset),
        contributions: data.contributions.map(c => c.assetId === id ? { ...c, account: accountType(c, next) } : c)
    };
}

export function homeBudget(housing: Housing, field: 'price' | 'downPayment' | 'loanAmount', value: number): Housing {
    const round = (n: number) => Math.round(n * 10000) / 10000;
    if (field === 'loanAmount') return { ...housing, loanAmount: value, price: round(housing.downPayment + value) };
    const next = { ...housing, [field]: value };
    return { ...next, loanAmount: Math.max(0, round(next.price - next.downPayment)) };
}

export function changePeriod(data: ProjectData, field: 'startAge' | 'baseYear' | 'endAge' | 'birthYear', value: number) {
    const self = data.people.find(p => p.relation === 'self')!;
    const settings: SimulationSettings = { ...data.settings };
    if (field === 'birthYear') settings.startAge = settings.baseYear - value;
    else if (field === 'startAge') {
        settings.startAge = value;
        settings.baseYear = self.birthYear + value;
    } else if (field === 'baseYear') {
        settings.baseYear = value;
        settings.startAge = value - self.birthYear;
    } else settings.endAge = value;
    return {
        ...data, settings,
        // A home owned from the start stays tied to the first year.
        housing: data.housing.owned ? { ...data.housing, purchaseAge: settings.startAge } : data.housing,
        people: field === 'birthYear' ? data.people.map(p => p === self ? { ...p, birthYear: value } : p) : data.people
    };
}

export function starterPlan(age: number, salary: number, cash: number, living: number, rent: number, year: number): ProjectData {
    const { people, housing, settings } = structuredClone(initialData);
    const self: Person = { ...people[0], name: '本人', birthYear: year - age };
    return {
        people: [self],
        incomes: salary > 0 ? [{ id: 'income', name: '給与', personId: self.id, category: 'salary',
            amount: salary, startAge: age, endAge: Math.max(age, 64) }] : [],
        assets: [{ id: 'cash', name: '預貯金', type: 'cash', term: 'short', initialAmount: cash, rate: 0 }],
        contributions: [], educationPlans: [], events: [], personalFixedCosts: [],
        livingCostSteps: [{ id: 'living', startAge: age, breakdown: {
            food: 0, communication: 0, dailyGoods: 0, utilities: 0, hobby: 0, other: living
        } }],
        housing: { ...housing, rentOnly: true, rentalCost: rent, mortgageTaxCreditEnabled: false },
        settings: { ...settings, baseYear: year, startAge: age, endAge: Math.max(age, 95) }
    };
}
