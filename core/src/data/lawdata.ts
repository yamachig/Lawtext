import type * as std from "../law/std/index.ts";
import * as analyzer from "../analyzer/index.ts";
import * as util from "../util/index.ts";
import { parse } from "../parser/lawtext.ts";
import type { ErrorMessage } from "../parser/cst/error.ts";
import type { LawXMLStruct } from "./loaders/common.ts";
import { xmlToEL } from "../node/el/xmlToEL.ts";
import { getLawList } from "../law/getLawList.js";


export interface LawDataCore {
    el: std.Law,
    analysis: analyzer.Analysis,
}

export interface BaseXMLLawDataProps {
    xml: string,
    lawXMLStruct: LawXMLStruct | null,
}
export interface BaseLawtextLawDataProps {
    lawtext: string,
}

export type BaseLawDataProps = BaseXMLLawDataProps | BaseLawtextLawDataProps;

export type LawDataResult<TLawDataProps extends BaseLawDataProps> =
    { ok: true, lawData: LawDataCore & TLawDataProps, lawtextErrors?: ErrorMessage[]} | {ok: false, error: Error};

export class Timing {
    public searchLawID: number | null = null;
    public fetchStoredLawInfo: number | null = null;
    public loadData: number | null = null;
    public parseXMLOrLawtext: number | null = null;
    public addControlTags: number | null = null;
    public analyze: number | null = null;
    public updateComponents: number | null = null;

    public toString(): string {
        return `
Timing {
    searchLawID: ${this.searchLawID} ms,
    fetchStoredLawInfo: ${this.fetchStoredLawInfo} ms,
    loadData: ${this.loadData} ms,
    parseXMLOrLawtext: ${this.parseXMLOrLawtext} ms,
    addControlTags: ${this.addControlTags} ms,
    analyze: ${this.analyze} ms,
    updateComponents: ${this.updateComponents} ms,
}
`.trim();
    }
}

export const toLawData = async <TLawDataProps extends BaseLawDataProps>(
    props: TLawDataProps,
    onMessage: (message: string) => unknown,
    timing: Timing,
): Promise<LawDataResult<TLawDataProps>> => {
    const _props = props as BaseLawDataProps;
    try {
        if ("xml" in _props) {

            onMessage("法令XMLをパースしています...");
            // console.log("toLawData: parsing law xml...");
            await util.wait(30);
            const [parseXMLOrLawtextTime, el] = await util.withTime(xmlToEL)(_props.xml);
            timing.parseXMLOrLawtext = parseXMLOrLawtextTime;

            onMessage("法令名一覧を取得しています...");
            void await getLawList();

            onMessage("法令を解析しています...");
            // console.log("onNavigated: analysing law...");
            await util.wait(30);
            const [analyzeTime, analysis] = await util.withTime(analyzer.analyze)({ elToBeModified: el as std.Law });
            timing.analyze = analyzeTime;

            return {
                ok: true,
                lawData: {
                    ...(_props as typeof props),
                    el: el as std.Law,
                    analysis,
                },
            };
        } else if ("lawtext" in _props) {

            onMessage("Lawtextをパースしています...");
            // console.log("onNavigated: parsing lawtext...");
            await util.wait(30);
            const [parseXMLOrLawtextTime, { value: el, errors }] = await util.withTime(parse)(_props.lawtext);
            timing.parseXMLOrLawtext = parseXMLOrLawtextTime;

            onMessage("法令を解析しています...");
            // console.log("onNavigated: analysing law...");
            await util.wait(30);
            const [analyzeTime, analysis] = await util.withTime(analyzer.analyze)({ elToBeModified: el as std.Law });
            timing.analyze = analyzeTime;

            return {
                ok: true,
                lawData: {
                    ...(_props as typeof props),
                    el: el as std.Law,
                    analysis,
                },
                lawtextErrors: errors,
            };
        } else {
            throw util.assertNever(_props);
        }
    } catch (origError) {
        const error = new Error(`読み込んだ法令データにエラーがあります: ${origError}`);
        error.stack = `${error.stack}
    Original Error:
    ${(origError as Error).stack}
    `;
        return {
            ok: false,
            error,
        };
    }
};
