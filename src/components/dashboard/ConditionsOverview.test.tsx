// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { initialData } from '../../store/initialData';
import { starterPlan } from '../../lib/planEdits';
import { normalizeProjectData } from '../../lib/projectDataNormalizer';
import { calculateSimulation } from '../../logic/engine';
import type { ProjectData } from '../../types';
import { ConditionsOverview } from './ConditionsOverview';

afterEach(cleanup);

function show(input: ProjectData) {
    const data = normalizeProjectData(input);
    const edit = vi.fn();
    render(<ConditionsOverview data={data} selected={calculateSimulation(data)[0]} edit={edit} />);
    return edit;
}

it('lists a pension row only when the simulation uses it', () => {
    show(structuredClone(initialData));
    expect(screen.queryByText(/老齢厚生年金/)).toBeNull();
    cleanup();
    const manual = structuredClone(initialData);
    manual.settings.policy!.publicPensionAutoCalculationEnabled = false;
    show(manual);
    expect(screen.getAllByText(/老齢厚生年金/).length).toBeGreaterThan(0);
});

it('describes a single renter without loan or child details and opens the matching section', () => {
    const edit = show(starterPlan(35, 500, 100, 10, 5, 2026));
    expect(screen.getByText('賃貸を継続')).toBeTruthy();
    expect(screen.queryByText('頭金 / 借入')).toBeNull();
    expect(screen.queryByText('投資の現金化')).toBeNull();
    expect(screen.getByText('子どもの登録はありません')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '住まいを編集' }));
    expect(edit).toHaveBeenCalledWith('housing');
});
