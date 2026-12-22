import type { ProjectData } from '../types';
import { withPolicyDefaults } from './policyDefaults';
import { parseProject } from './projectSchema';
import { accountType } from '../logic/portfolio';

export function normalizeProjectData(input: unknown): ProjectData {
    const data = withPolicyDefaults(parseProject(input));
    const settings = data.settings;
    return {
        ...data,
        settings: {
            ...settings,
            assetTransferAges: { investment: 65, dc: 65, ...settings.assetTransferAges },
            glipCompatibility: { includeTransfersInIncomeTotal: false, ...settings.glipCompatibility },
            retirementWithdrawalStrategy: { enabled: false, startAge: 65, ...settings.retirementWithdrawalStrategy }
        },
        personalFixedCosts: data.personalFixedCosts.map(row => ({
            ...row, kind: row.kind ?? (row.name.includes('保険') ? 'insurance' : 'fixed')
        })),
        contributions: data.contributions.map(row => ({
            ...row, account: accountType(row, data.assets.find(asset => asset.id === row.assetId)!)
        }))
    };
}
