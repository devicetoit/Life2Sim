import type { AnnualResult, ProjectData } from '../types';

// Keep amounts, year-by-year relationships and references, but omit arbitrary names and original IDs.
export function consultationData(data: ProjectData, results: AnnualResult[]) {
    const people = new Map(data.people.map((row, i) => [row.id, 'p' + (i + 1)]));
    const assets = new Map(data.assets.map((row, i) => [row.id, 'a' + (i + 1)]));
    const events = new Map(data.events.map((row, i) => [row.name, 'イベント' + (i + 1)]));
    const aliases = { self: '本人', spouse: '配偶者', child: '子', other: '家族' };
    const plan = {
        people: data.people.map((p, i) => ({ ...p, id: people.get(p.id), name: aliases[p.relation] + (i + 1) })),
        incomes: data.incomes.map((r, i) => ({
            ...r, id: 'i' + i, personId: people.get(r.personId), name: '収入' + (i + 1)
        })),
        assets: data.assets.map((r, i) => ({ ...r, id: assets.get(r.id), name: '資産' + (i + 1) })),
        contributions: data.contributions.map((r, i) => ({
            ...r, id: 'c' + i, name: '積立' + (i + 1), assetId: assets.get(r.assetId),
            targetAssetIdAfterEnd: assets.get(r.targetAssetIdAfterEnd ?? '')
        })),
        livingCostSteps: data.livingCostSteps.map((r, i) => ({ ...r, id: 'l' + i })),
        events: data.events.map((r, i) => ({ ...r, id: 'e' + i, name: events.get(r.name) })),
        educationPlans: data.educationPlans.map(p => ({
            childId: people.get(p.childId), totalAmountOverride: p.totalAmountOverride,
            stages: p.stages?.map(({ startAge, endAge, totalAmount }, i) => ({
                id: 's' + i, name: '教育費' + (i + 1), startAge, endAge, totalAmount
            }))
        })),
        housing: {
            ...data.housing, danshinType: undefined, allDiseaseType: undefined,
            prepayments: data.housing.prepayments?.map((r, i) => ({ ...r, id: 'h' + i }))
        },
        personalFixedCosts: data.personalFixedCosts.map((r, i) => ({
            ...r, id: 'f' + i, personId: people.get(r.personId ?? ''), name: '固定費' + (i + 1)
        })),
        settings: data.settings
    };
    const years = results.map(r => ({
        ...r,
        events: r.events.map(name => events.get(name) ?? (name === '住宅購入' || name === '世帯主の死亡' ? name : 'イベント')),
        assets: {
            ...r.assets,
            byCategory: Object.fromEntries(data.assets.map(a => [assets.get(a.id), r.assets.byCategory[a.id]]))
        }
    }));
    return { plan, years };
}
