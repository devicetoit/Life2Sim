import type { AnnualResult, Asset, Contribution, ProjectData } from '../types';
import { idecoAnnualLimit } from '../rules/policyRules';
import rules from '../rules/investment.json';

export function accountType(row: Contribution, asset: Asset): NonNullable<Contribution['account']> {
    if (asset.type === 'cash') return 'standard';
    if (asset.type === 'dc') return 'ideco';
    if (row.account) return row.account === 'nisa' ? 'nisa' : 'standard';
    return /nisa/i.test(row.name) ? 'nisa' : 'standard';
}

interface Balance extends Asset {
    amount: number;
    nisa: number;
    cost: number;
}

function liquidate(asset: Balance, requested: number) {
    const amount = Math.min(Math.max(0, asset.amount), Math.max(0, requested));
    if (!amount) return { amount, restored: 0 };
    const fraction = amount / asset.amount;
    const restored = asset.cost * fraction;
    asset.cost -= restored;
    asset.nisa *= 1 - fraction;
    asset.amount -= amount;
    return { amount, restored };
}

function snapshot(accounts: Balance[]): AnnualResult['assets'] {
    const value = (term: Asset['term']) => accounts.reduce((sum, a) => sum + (a.term === term ? a.amount : 0), 0);
    const shortTerm = value('short'), mediumTerm = value('medium'), longTerm = value('long');
    return {
        shortTerm, mediumTerm, longTerm, total: shortTerm + mediumTerm + longTerm,
        available: accounts.reduce((sum, a) => sum + (a.type !== 'dc' ? a.amount : 0), 0),
        byCategory: Object.fromEntries(accounts.map(a => [a.id, a.amount]))
    };
}

export function createPortfolio(data: ProjectData) {
    const { policy = {}, assetTransferAges, retirementWithdrawalStrategy: retirement } = data.settings;
    const accounts = data.assets.map(a => ({ ...a, amount: a.initialAmount, nisa: 0, cost: 0 }));
    const cash = accounts.filter(a => a.type === 'cash');
    if (!cash.length) throw new Error('収支を反映する現金口座を1件以上設定してください。');
    const investments = accounts.filter(a => a.type === 'investment');
    const totalLimit = policy.nisaLifetimeLimitManYen ?? rules.nisa.lifetime_limits.total / 10000;
    let used = policy.nisaLifetimeUsedManYen ?? 0;
    let previous = snapshot(accounts).total;
    let contributionYears = 0;
    const cashTotal = () => cash.reduce((sum, a) => sum + a.amount, 0);

    function grow() {
        let netReturn = 0, investmentTax = 0;
        for (const account of accounts) {
            const gain = Math.max(0, account.amount) * account.rate / 100;
            const taxable = account.type === 'investment' ? Math.max(0, (account.amount - account.nisa) * account.rate / 100) : 0;
            const tax = taxable * (policy.investmentTaxRate ?? 0.20315);
            investmentTax += tax;
            netReturn += gain - tax;
            account.amount += gain - tax;
            account.nisa *= 1 + account.rate / 100;
        }
        return { netReturn, investmentTax };
    }

    function contribute(age: number, year: number, isDead: boolean, receivesPension = false) {
        let annualRoom = rules.nisa.annual_limits.combined / 10000;
        const dcLimit = receivesPension && age >= 60 ? 0 : idecoAnnualLimit(year, policy, age);
        let investment = 0, ideco = 0, unfundedContribution = 0, taxableContribution = 0;
        for (const row of data.contributions) {
            if (age < row.startAge || age > row.endAge) continue;
            const account = accounts.find(a => a.id === row.assetId);
            if (!account) continue;
            const requested = row.amount * (row.frequency === 'monthly' ? 12 : 1);
            const kind = accountType(row, account);
            let amount = requested;
            if (kind === 'ideco') {
                amount = isDead || age >= (assetTransferAges?.dc ?? 65) ? 0 : Math.min(requested, Math.max(0, dcLimit - ideco));
                ideco += amount;
                unfundedContribution += requested - amount;
            } else if (kind === 'nisa') {
                const sheltered = Math.min(requested, annualRoom, Math.max(0, totalLimit - used));
                account.nisa += sheltered;
                account.cost += sheltered;
                used += sheltered;
                annualRoom -= sheltered;
                taxableContribution += requested - sheltered;
            }
            account.amount += amount;
            investment += amount;
        }
        if (ideco > 0) contributionYears++;
        return { investment, ideco, unfundedContribution, taxableContribution };
    }

    // The DC balance that settle() will move to cash in this year.
    const dcDue = (age: number) => age < (assetTransferAges?.dc ?? 65) ? 0
        : accounts.reduce((sum, a) => sum + (a.type === 'dc' ? Math.max(0, a.amount) : 0), 0);

    function settle(age: number, cashflow: number) {
        const financing = { assetLiquidation: 0, assetTransfer: 0, total: 0 };
        cash[0].amount += cashflow;
        // Draw other cash accounts before selling investments.
        for (const source of cash.slice(1)) {
            cash[0].amount += liquidate(source, -cash[0].amount).amount;
        }
        const keepInvested = retirement?.enabled && age >= (retirement.startAge ?? 65);
        for (const source of accounts) {
            if (source.type === 'cash') continue;
            const transferAge = assetTransferAges?.[source.type] ?? 65;
            if (age < transferAge || (source.type === 'investment' && keepInvested)) continue;
            const { amount, restored } = liquidate(source, source.amount);
            cash[0].amount += amount;
            used = Math.max(0, used - restored);
            financing.assetTransfer += amount;
        }
        for (const source of investments) {
            if (cash[0].amount >= 0) break;
            const { amount, restored } = liquidate(source, -cash[0].amount);
            cash[0].amount += amount;
            // Sales take place after this year's purchases. Cost becomes available next year.
            used = Math.max(0, used - restored);
            financing.assetLiquidation += amount;
        }
        financing.total = financing.assetTransfer + financing.assetLiquidation;
        const assets = snapshot(accounts);
        const assetChange = assets.total - previous;
        previous = assets.total;
        return { financing, assets, assetChange };
    }

    return { grow, contribute, settle, cashTotal, dcDue, dcYears: () => contributionYears };
}
