import type { SentenceEnvsStruct } from "./getSentenceEnvs.ts";
import getSentenceEnvs from "./getSentenceEnvs.ts";
import detectVariableReferences from "./detectVariableReferences/index.ts";
import type { Declarations } from "./common/declarations.ts";
import type { ____VarRef } from "../node/el/controls/varRef.ts";
import type * as std from "../law/std/index.ts";
import type { ErrorMessage } from "../parser/cst/error.ts";
import detectDeclarations from "./detectDeclarations/index.ts";
import { processLawTitleBeforePointerRanges } from "./detectDeclarations/processLawTitleAlias.ts";
import type { ____PointerRanges } from "../node/el/controls/index.ts";
import type { PointerEnvsStruct } from "./pointerEnvs/getPointerEnvs.ts";
import getPointerEnvs from "./pointerEnvs/getPointerEnvs.ts";
import getScope from "./pointerEnvs/getScope.ts";
import detectPointers from "./detectPointers.ts";
import { getLawList } from "../law/getLawList.js";
import { citedLawTitle } from "../law/lawTitle.ts";

export interface AnalyzeOptions {
    elToBeModified: std.StdEL | std.__EL,
}

export interface Analysis extends SentenceEnvsStruct, PointerEnvsStruct {
    pointerRangesList: ____PointerRanges[];
    declarations: Declarations,
    variableReferences: ____VarRef[],
    errors: ErrorMessage[],
}

let _citedLawTitleByLawNum: Map<string, string> | null = null;
let _lawNumsByLawTitleMap: Map<string, string[]> | null = null;

const getCitedLawTitleByLawNum = async () => {
    if (!_citedLawTitleByLawNum) {
        const lawList = await getLawList();
        _citedLawTitleByLawNum = new Map(lawList.map(({ lawNum, lawTitle }) => [lawNum, citedLawTitle(lawNum, lawTitle)]));
    }
    return _citedLawTitleByLawNum;
};

const getLawNumsByLawTitleMap = async () => {
    if (!_lawNumsByLawTitleMap) {
        const lawList = await getLawList();
        const titled = new Map<string, string[]>();
        const untitled = new Map<string, string[]>();
        for (const { lawNum, lawTitle } of lawList) {
            const cited = citedLawTitle(lawNum, lawTitle);
            const map = (cited === lawTitle) ? titled : untitled;
            const lawNums = map.get(cited);
            if (lawNums) {
                if (!lawNums.includes(lawNum)) lawNums.push(lawNum);
            } else {
                map.set(cited, [lawNum]);
            }
        }
        for (const [cited, lawNums] of untitled) {
            if (!titled.has(cited)) titled.set(cited, lawNums);
        }
        _lawNumsByLawTitleMap = titled;
    }
    return _lawNumsByLawTitleMap;
};

let _lawTitleLength: ((lawNum: string) => number | null) | null = null;

export const getLawTitleLength = async () => {
    if (!_lawTitleLength) {
        const citedLawTitleByLawNum = await getCitedLawTitleByLawNum();

        _lawTitleLength = (lawNum: string): number | null => {
            return citedLawTitleByLawNum.get(lawNum)?.length ?? null;
        };
    }
    return _lawTitleLength;
};

let _lawTitleByLawNum: ((lawNum: string) => string | null) | null = null;

export const getLawTitleByLawNum = async () => {
    if (!_lawTitleByLawNum) {
        const citedLawTitleByLawNum = await getCitedLawTitleByLawNum();

        _lawTitleByLawNum = (lawNum: string): string | null => {
            return citedLawTitleByLawNum.get(lawNum) ?? null;
        };
    }
    return _lawTitleByLawNum;
};

let _lawNumsByLawTitle: ((lawTitle: string) => readonly string[]) | null = null;

export const getLawNumsByLawTitle = async () => {
    if (!_lawNumsByLawTitle) {
        const lawNumsByLawTitle = await getLawNumsByLawTitleMap();

        _lawNumsByLawTitle = (lawTitle: string): readonly string[] => {
            return lawNumsByLawTitle.get(lawTitle) ?? [];
        };
    }
    return _lawNumsByLawTitle;
};

export const analyze = async (options: AnalyzeOptions): Promise<Analysis> => {
    const {
        elToBeModified,
    } = options;
    const errors: ErrorMessage[] = [];

    const lawTitleLength = await getLawTitleLength();
    const lawNumsByLawTitle = await getLawNumsByLawTitle();
    const lawTitleByLawNum = await getLawTitleByLawNum();

    const sentenceEnvsStruct = getSentenceEnvs(elToBeModified);

    const appdxPointersResult = detectPointers(elToBeModified);
    errors.push(...appdxPointersResult.errors);
    const appdxPointers = appdxPointersResult.value;

    const getPointerEnvsResult = getPointerEnvs({ sentenceEnvsStruct, appdxPointers });
    errors.push(...getPointerEnvsResult.errors);
    const pointerEnvsStruct = getPointerEnvsResult.value;

    // detectDeclarations partially locates PointerRanges, assuming the located PointerRanges are all internal.
    const detectDeclarationsResult = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, lawTitleLength, lawNumsByLawTitle, lawTitleByLawNum);
    const declarations = detectDeclarationsResult.value.declarations;
    const lawRefByDeclarationID = detectDeclarationsResult.value.lawRefByDeclarationID;
    errors.push(...detectDeclarationsResult.errors);

    const detectVariableReferencesResult = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
    const variableReferences = detectVariableReferencesResult.value.varRefs;
    errors.push(...detectVariableReferencesResult.errors);

    // Law titles without LawNum immediately followed by PointerRanges (e.g. "検察庁法第二条第四項").
    // This is processed after detectVariableReferences, so that the names declared in the law
    // (including law titles declared with LawNum) are kept as VarRef's and are not processed here.
    {
        const result = processLawTitleBeforePointerRanges(
            sentenceEnvsStruct,
            declarations,
            detectDeclarationsResult.value.lawRefs,
            lawNumsByLawTitle,
            lawTitleByLawNum,
        );
        errors.push(...result.errors);
        for (const { lawRef, sentenceEnv } of result.value) {
            sentenceEnv.addPointerLike({
                textRange: sentenceEnv.textRageOfEL(lawRef),
                pointerLike: lawRef,
            });
        }
    }

    // Locate remaining PointerRanges. This time, the remaining PointerRanges are located considering LawRef's and VarRef's for laws.
    for (const pointerRanges of pointerEnvsStruct.pointerRangesList) {
        getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
                force: true,
            },
        });
    }

    return {
        declarations,
        variableReferences,
        ...sentenceEnvsStruct,
        ...pointerEnvsStruct,
        errors,
    };
};
