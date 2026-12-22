import type { SimulationSettings } from '../types';
import pension from '../rules/pension.json';

const DEFAULT_TRANSFER_AGE = 65;

export const pensionClaimAge = ({ policy }: SimulationSettings) =>
    policy?.publicPensionClaimAge ?? pension.old_age_basic_pension.default_claim_age;

// The age at which an asset of this type moves to cash.
export const transferAge = ({ assetTransferAges }: SimulationSettings, type: 'investment' | 'dc') =>
    assetTransferAges?.[type] ?? DEFAULT_TRANSFER_AGE;

// From this age investments are sold only to cover shortfalls. Undefined when they are moved at once.
export const withdrawalAge = ({ retirementWithdrawalStrategy: strategy }: SimulationSettings) =>
    strategy?.enabled ? strategy.startAge ?? DEFAULT_TRANSFER_AGE : undefined;
