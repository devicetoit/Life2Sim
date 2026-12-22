import { Info } from 'lucide-react';
import type { ProjectData, AnnualResult } from '../../types';
import { planWarnings } from '../../lib/planWarnings';
import type { Section } from '../../lib/sections';

interface Props {
    data: ProjectData;
    results: AnnualResult[];
    edit: (s: Section) => void;
}

export function Assumptions({ data, results, edit }: Props) {
    const warnings = planWarnings(data, results);
    return <details className="assumptions">
        <summary><Info size={17} />計算の前提と出典
            {warnings.length > 0 && <span>確認事項 {warnings.length}件</span>}
        </summary>
        {warnings.length > 0 && <ul>{warnings.map(({ link, text }) => <li key={text}>
            {text} <button className="text-action" onClick={() => edit(link)}>設定を開く</button>
        </li>)}</ul>}
        <p>金額は年末時点の名目額です。金融資産は不動産価値や住宅ローン残高を含みません。0円以下は未補填の不足を含み、借入利息は加算しません。</p>
        <p>2026年12月確認の制度を年単位で概算します。将来は登録済みの最新ルールを継続します。住民税と国保などの保険料は同年の所得で計算し、私的年金とその他収入の課税には対応していません。退職後の保険料は東京23区または全国平均の料率を使い、お住まいの地域とは差があります。</p>
        <p>投資は毎年一定の利回りで利益に年ごとに課税し、初期投資残高は課税口座扱いです。NISAは1人分の合算枠のみを扱います。DCは一時金で受け取るものとし、退職金と近い時期なら控除の重なりも反映します。相場変動は含みません。</p>
        <p>将来の受取額や資産の保証はありません。実際の決定前には公的資料や専門家に確認してください。</p>
        <div className="sources">
            <a href="https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1410.htm" target="_blank" rel="noreferrer">国税庁</a>
            <a href="https://www.nenkin.go.jp/service/jukyu/seido/roureinenkin/jukyu-yoken/20150401-02.html" target="_blank" rel="noreferrer">日本年金機構</a>
            <a href="https://www.cfa.go.jp/policies/kokoseido/jidouteate/mottoouen" target="_blank" rel="noreferrer">こども家庭庁</a>
            <a href="https://www.fsa.go.jp/policy/nisa2/know/" target="_blank" rel="noreferrer">金融庁</a>
            <a href="https://www.mlit.go.jp/jutakukentiku/house/jutakukentiku_house_tk2_000017.html" target="_blank" rel="noreferrer">国土交通省</a>
        </div>
    </details>;
}
