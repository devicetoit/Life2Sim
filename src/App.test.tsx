// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useStore } from './store';
import { formatAmount } from './lib/format';
import { starterPlan } from './lib/planEdits';
import App from './App';

vi.mock('./lib/supabaseClient', () => ({ supabase: null }));

let wide = true;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const input = (name: string, value: number) => fireEvent.change(screen.getByLabelText(name), { target: { value: String(value) } });
const app = useStore.getState;

beforeEach(() => {
    wide = true;
    app().reset();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.stubGlobal('matchMedia', () => ({ matches: wide, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal('scrollTo', vi.fn());
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
    HTMLElement.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
});

async function mount() {
    render(<App />);
    await screen.findByRole('button', { name: '家族・期間' }, { timeout: 4000 });
}

it('updates the comparison, chart and table; changes policy before blur and restores', async () => {
    await mount();
    const initial = app().results;
    click('比較を始める');
    click('収入');
    const salary = screen.getAllByLabelText('収入終了年齢')[0];
    fireEvent.change(salary, { target: { value: '45' } });
    const edited = app().results;
    expect(edited.at(-1)!.assets.total).toBeLessThan(0);
    expect(button(/95歳の資産/).textContent).toContain(formatAmount(edited.at(-1)!.assets.total));
    expect(screen.getByText('比較元の資産')).toBeTruthy();
    click('年間収支');
    expect(screen.getByText('積立', { selector: '.chart-legend span' })).toBeTruthy();
    click('年次表');
    const table = await screen.findByRole('table', {}, { timeout: 6000 });
    const last = within(table).getAllByRole('row').at(-1)!;
    expect(last.textContent).toContain(formatAmount(edited.at(-1)!.assets.total));
    fireEvent.click(screen.getByLabelText('公的年金を自動計算'));
    expect(app().results.find(r => r.age === 65)!.income.self.publicPension).toBe(230);
    expect(last.textContent).toContain(formatAmount(app().results.at(-1)!.assets.total));
    click('元に戻す');
    expect(app().results).toBe(initial);
    expect(app().comparison).toBeNull();
}, 20000);

it('lets a user correct the period, including a single year without 65', async () => {
    await mount();
    input('終了年齢', 20);
    expect(app().error).toMatch(/終了年齢/);
    expect(screen.getByText(/直前の結果を表示しています/)).toBeTruthy();
    expect(button(/95歳の資産/)).toBeTruthy();
    expect(screen.getByLabelText('終了年齢').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText('開始年齢').getAttribute('aria-invalid')).toBeNull();
    input('終了年齢', 35);
    expect(screen.getByText('試算対象外')).toBeTruthy();
    expect(screen.getByRole('img', { name: /35歳から35歳/ })).toBeTruthy();
    expect(screen.queryByText(/100歳まで/)).toBeNull();
});

it('removes linked income, adjusts the loan, and saves no plans without permission', async () => {
    await mount();
    click(/配偶者.*を削除/);
    expect(app().results[0].income.total).toBe(712);
    click('住まい');
    input('購入価格', 7500);
    expect(app().data.housing.loanAmount).toBe(7000);
    fireEvent.click(screen.getByLabelText('賃貸を続ける'));
    expect(app().results.every(r => !r.expense.repayment)).toBe(true);
    expect(localStorage.length).toBe(0);
});

it('supports an editor dialog and a new plan without an initial household', async () => {
    wide = false;
    render(<App />);
    click('新しいプランを作る');
    input('今年の年齢', 35);
    input('額面年収', 500);
    input('現在の預貯金', 100);
    input('生活費（月額・住居費を除く）', 10);
    input('家賃（月額）', 5);
    click('試算を始める');
    expect(app().data.people).toHaveLength(1);
    expect(app().source).toBe('plan');
    expect(app().data.housing.rentOnly).toBe(true);
    click('試算条件を編集');
    await screen.findByRole('button', { name: '家族・期間' });
    input('終了年齢', 55);
    click('結果を見る');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button(/55歳の資産/)).toBeTruthy();
});

it('round-trips the file control and prevents stale status on a rejected file', async () => {
    const user = userEvent.setup({ applyAccept: false });
    await mount();
    click('保存・読込を開く');
    const plan = starterPlan(30, 400, 10, 12, 4, 2026);
    const target = screen.getByLabelText('JSONファイルを選択');
    const file = new File([JSON.stringify(plan)], 'sample.json', { type: 'application/json' });
    await user.upload(target, file);
    await screen.findByText('JSONからプランを読み込みました。');
    const loaded = app().data;
    expect(loaded.settings.startAge).toBe(30);
    await user.upload(target, new File(['{"settings":{}}'], 'broken.json'));
    await screen.findByRole('alert');
    expect(app().data).toBe(loaded);
    expect(screen.queryByText('JSONからプランを読み込みました。')).toBeNull();
    await user.upload(target, file);
    await screen.findByText('JSONからプランを読み込みました。');
    click('端末に保存');
    expect(localStorage.length).toBe(1);
    click('サンプルに戻す');
    click('端末から読込');
    expect(app().data).toEqual(loaded);
    click('端末の保存データを削除');
    expect(localStorage.length).toBe(0);
});

it('downloads real JSON, TXT, Markdown and all CSV years through their controls', async () => {
    const filenames: string[] = [];
    const blobs: Blob[] = [];
    URL.createObjectURL = vi.fn((blob: Blob) => { blobs.push(blob); return 'blob:plan'; });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        filenames.push(this.download);
    });
    const read = (blob: Blob) => new Promise<string>(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsText(blob);
    });
    await mount();
    click('保存・読込を開く');
    click('JSONで保存');
    click('設定一覧 TXT');
    click('AI相談用 MD');
    expect(JSON.parse(await read(blobs[0]))).toEqual(app().data);
    expect(await read(blobs[1])).toContain('[Settings]');
    expect(await read(blobs[2])).toContain('年次結果サマリー');
    click('比較を始める');
    click('収入');
    fireEvent.change(screen.getAllByLabelText('収入終了年齢')[0], { target: { value: '45' } });
    click('年次表');
    fireEvent.click(await screen.findByText('全項目CSV', {}, { timeout: 6000 }));
    expect(filenames.map(s => s.split('.').at(-1))).toEqual(['json', 'txt', 'md', 'csv']);
    const [header, ...rows] = (await read(blobs[3])).split('\r\n');
    const columns = header.split(',');
    expect(rows).toHaveLength(61);
    expect(columns).toContain('比較元の資産');
    for (const [i, row] of rows.entries()) {
        const fields = row.split(',');
        expect(fields[columns.indexOf('年末資産')]).toBe(app().results[i].assets.total.toFixed(1));
        expect(fields[columns.indexOf('比較元の資産')]).toBe(app().comparison!.results[i].assets.total.toFixed(1));
    }
}, 15000);

it('compares another file by year, discloses disjoint periods, and adopts it only on request', async () => {
    await mount();
    const original = app().data;
    click('保存・読込を開く');
    const reference = starterPlan(35, 400, 50, 12, 3, 2100);
    const file = new File([JSON.stringify(reference)], 'reference.json', { type: 'application/json' });
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('比較元JSONファイルを選択'), file);
    await screen.findByText(/試算期間に重なりがありません/);
    expect(app().data).toBe(original);
    expect(app().comparison?.data.settings.baseYear).toBe(2100);
    click('比較元を採用');
    expect(app().data.settings.baseYear).toBe(2100);
    expect(app().comparison).toBeNull();
    expect(app().dirty).toBe(false);
}, 15000);

function selectOption(name: string, value: string) {
    fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
}

const selectedYear = () => (screen.getByRole('combobox', { name: '内訳を表示する年' }) as HTMLSelectElement).value;

it('retains the chosen year and view across invalid edits and only falls back outside the period', async () => {
    await mount();
    selectOption('内訳を表示する年', '2040');
    click('年間収支');
    input('終了年齢', 30);
    expect(selectedYear()).toBe('2040');
    input('終了年齢', 95);
    expect(selectedYear()).toBe('2040');
    expect(button('年間収支').getAttribute('aria-pressed')).toBe('true');
    input('終了年齢', 40);
    expect(selectedYear()).toBe('2030');
    input('終了年齢', 95);
    expect(selectedYear()).toBe('2040');
}, 15000);

it('keeps the table selection and column group when a validation error is fixed', async () => {
    await mount();
    click('年次表');
    const table = await screen.findByRole('table', {}, { timeout: 6000 });
    fireEvent.click(within(table).getByRole('button', { name: /50歳.*2040/ }));
    selectOption('年次表の表示項目', '収入');
    input('終了年齢', 30);
    input('終了年齢', 95);
    const restored = screen.queryByRole('table');
    expect(restored).toBeTruthy();
    expect(restored?.querySelector('tr[aria-current=true]')?.textContent).toContain('50歳');
    expect(restored?.textContent).toContain('本人給与');
}, 20000);

it('explains a fixed peak beside the starting income and previews the selected year', async () => {
    await mount();
    selectOption('内訳を表示する年', '2040');
    click('比較を始める');
    click('収入');
    const salary = screen.getAllByLabelText(/収入金額/)[0];
    fireEvent.change(salary, { target: { value: '600' } });
    expect(app().results[0].income.self.salary).toBe(600);
    expect(app().results[15].income.self.salary).toBe(900);
    expect(screen.queryByText(/開始額を変えても50歳の金額は変わりません/)).toBeTruthy();
    const preview = screen.getByLabelText('世帯主 給与の選択年の金額');
    expect(preview.textContent).toContain('2040年');
    expect(preview.textContent).toContain('900.0万円');
    fireEvent.change(screen.getAllByLabelText('ピーク金額')[0], { target: { value: '850' } });
    expect(preview.textContent).toContain('850.0万円');
    click('ピーク設定を解除');
    expect(preview.textContent).toContain('600.0万円');
    expect(app().results[15].income.self.salary).toBe(600);
    click('元に戻す');
    expect(selectedYear()).toBe('2040');
    expect(app().results[0].income.self.salary).toBe(700);
}, 18000);

it('clears the previous import confirmation, JSON draft and year on a new plan', async () => {
    await mount();
    click('保存・読込を開く');
    const user = userEvent.setup();
    const file = new File([JSON.stringify(app().data)], 'sample.json', { type: 'application/json' });
    await user.upload(screen.getByLabelText('JSONファイルを選択'), file);
    await screen.findByText('JSONからプランを読み込みました。');
    selectOption('内訳を表示する年', '2040');
    fireEvent.change(screen.getByLabelText('設定JSON'), { target: { value: 'old draft' } });
    click('新しいプランを作る');
    input('今年の年齢', 35);
    input('額面年収', 500);
    input('現在の預貯金', 300);
    input('生活費（月額・住居費を除く）', 15);
    input('家賃（月額）', 8);
    click('試算を始める');
    expect(app().data.people).toHaveLength(1);
    expect(screen.queryByText('JSONからプランを読み込みました。')).toBeNull();
    click('保存・読込を開く');
    expect((screen.getByLabelText('設定JSON') as HTMLTextAreaElement).value).toBe('');
    expect(selectedYear()).not.toBe('2040');
}, 15000);

it('shows a full-width overview, edits conditions and returns to the same table row', async () => {
    await mount();
    click('年次表');
    await screen.findByRole('table', {}, { timeout: 6000 });
    selectOption('内訳を表示する年', '2040');
    click('全体表示');
    expect(screen.getByRole('region', { name: '試算条件の一覧' })).toBeTruthy();
    expect(screen.queryByRole('complementary')).toBeNull();
    click('生活費を編集');
    const modal = screen.getByRole('dialog', { name: '試算条件' });
    fireEvent.change(within(modal).getAllByLabelText('食費')[0], { target: { value: '8' } });
    click('結果を見る');
    expect(app().results[0].expense.living).toBe(204);
    expect(screen.getByRole('table').querySelector('tr[aria-current=true]')?.textContent).toContain('50歳');
    click('通常表示に戻す');
    expect(screen.getByRole('complementary')).toBeTruthy();
    expect(selectedYear()).toBe('2040');
}, 20000);

it('starts from a family with a home and tries an idea against the original', async () => {
    wide = false;
    render(<App />);
    click('新しいプランを作る');
    input('今年の年齢', 40);
    input('額面年収', 500);
    fireEvent.click(screen.getByLabelText('配偶者がいる'));
    input('配偶者の今年の年齢', 38);
    input('配偶者の額面年収', 100);
    click('子どもを追加');
    click('子どもを追加');
    click('第1子を外す');
    input('第1子の今年の年齢', 8);
    input('現在の預貯金', 300);
    input('生活費（月額・住居費を除く）', 25);
    fireEvent.change(screen.getByLabelText('住まいの予定'), { target: { value: 'own' } });
    expect(screen.queryByLabelText('家賃（月額）')).toBeNull();
    input('住宅ローンの残り（なければ0）', 2500);
    click('試算を始める');
    expect(app().data.people.map(p => p.relation)).toEqual(['self', 'spouse', 'child']);
    expect(app().data.housing).toMatchObject({ owned: true, loanAmount: 2500, purchaseAge: 40 });
    const before = app().results;
    fireEvent.click(await screen.findByRole('button', { name: '生活費を月1万円減らすを試す' }, { timeout: 5000 }));
    expect(app().comparison?.results).toBe(before);
    expect(app().results.at(-1)!.assets.total).toBeGreaterThan(before.at(-1)!.assets.total);
    click('元に戻す');
    expect(app().results).toBe(before);
}, 15000);

it('names the field behind an error and never offers ideas for an unfinished entry', async () => {
    await mount();
    await screen.findByRole('button', { name: '生活費を月1万円減らすを試す' }, { timeout: 5000 });
    fireEvent.change(screen.getAllByLabelText('生年')[0], { target: { value: '198' } });
    expect(screen.getByRole('alert').textContent).toContain('生年・開始年・開始年齢');
    const birth = screen.getAllByLabelText('生年')[0];
    expect(birth.getAttribute('aria-invalid')).toBe('true');
    expect(birth.getAttribute('aria-describedby')).toContain(screen.getByRole('alert').id);
    expect((button('生活費を月1万円減らすを試す') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(birth, { target: { value: '1990' } });
    expect(birth.getAttribute('aria-invalid')).toBeNull();
}, 15000);

it('undoes a removal until something else changes', async () => {
    await mount();
    click('収入');
    const before = app();
    fireEvent.click(screen.getAllByRole('button', { name: /給与.*を削除/ })[0]);
    expect(app().data.incomes).toHaveLength(before.data.incomes.length - 1);
    expect(document.activeElement).toBe(button('元に戻す'));
    click('元に戻す');
    expect(app().data).toBe(before.data);
    expect(app().results).toEqual(before.results);
    expect(screen.queryByRole('button', { name: '元に戻す' })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: /給与.*を削除/ })[0]);
    fireEvent.change(screen.getAllByLabelText('収入金額')[0], { target: { value: '300' } });
    expect(screen.queryByRole('button', { name: '元に戻す' })).toBeNull();
}, 15000);

it('asks before discarding a partly entered plan, but not an untouched one', async () => {
    await mount();
    const ask = vi.mocked(window.confirm);
    click('新しいプランを作る');
    click('閉じる');
    expect(ask).not.toHaveBeenCalled();
    click('新しいプランを作る');
    input('今年の年齢', 42);
    ask.mockReturnValueOnce(false);
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect((screen.getByLabelText('今年の年齢') as HTMLInputElement).value).toBe('42');
    click('閉じる');
    expect(screen.queryByRole('dialog')).toBeNull();
}, 15000);

it('moves the mark to the remaining error when one of two is corrected', async () => {
    await mount();
    const birth = () => screen.getAllByLabelText('生年')[1];
    const end = () => screen.getByLabelText('終了年齢');
    const invalid = (field: HTMLElement) => field.getAttribute('aria-invalid') === 'true';
    const enter = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
    enter(end(), '9');
    enter(birth(), '198');
    expect([invalid(end()), invalid(birth())]).toEqual([false, true]);
    enter(end(), '95');
    expect([invalid(end()), invalid(birth())]).toEqual([false, true]);
    enter(end(), '9');
    enter(birth(), '1992');
    expect([invalid(end()), invalid(birth())]).toEqual([true, false]);
    enter(end(), '95');
    expect(app().error).toBeNull();
}, 15000);

it('loads a plan from an earlier version and says what was settled', async () => {
    await mount();
    click('保存・読込を開く');
    const old = structuredClone(app().data);
    old.housing.price = 5200;
    const file = new File([JSON.stringify(old)], 'old.json', { type: 'application/json' });
    await userEvent.setup().upload(screen.getByLabelText('JSONファイルを選択'), file);
    await screen.findByText(/JSONからプランを読み込みました。.*購入価格を5000万円に/);
    expect(app().data.housing.price).toBe(5000);
}, 15000);
