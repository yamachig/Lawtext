import type { SentenceEnvsStruct } from "../getSentenceEnvs.ts";
import type * as std from "../../law/std/index.ts";
import type { ErrorMessage } from "../../parser/cst/error.ts";
import type { WithErrorValue } from "../../parser/std/util.ts";
import { processNameInline } from "./processNameInline.ts";
import type { ____Declaration } from "../../node/el/controls/index.ts";
import { ____LawRef } from "../../node/el/controls/index.ts";
import type { SentenceEnv } from "../../node/container/sentenceEnv.ts";
import { processLawRef } from "./processLawRef.ts";
import type { LawTitleByLawNum } from "./processLawRef.ts";
import { isIgnoreAnalysis } from "../common/index.ts";
import { processNameList } from "./processNameList.ts";
import { Declarations } from "../common/declarations.ts";
import { processAmbiguousNameInline } from "./processAmbiguousNameInline.ts";
import type { PointerEnvsStruct } from "../pointerEnvs/getPointerEnvs.ts";
import type { LawNumsByLawTitle } from "./processLawTitleAlias.ts";
import { processLawTitleAlias } from "./processLawTitleAlias.ts";
import { splitQuotelessNames } from "./splitQuotelessName.ts";


export const detectDeclarationsByEL = (
    elToBeModified: std.StdEL | std.__EL,
    sentenceEnv: SentenceEnv,
    sentenceEnvsStruct: SentenceEnvsStruct,
    pointerEnvsStruct: PointerEnvsStruct,
    lawTitleLength: (lawNum: string) => number | null,
    lawTitleByLawNum: LawTitleByLawNum | null = null,
): WithErrorValue<{
    declarations: ____Declaration[],
    lawRefs: ____LawRef[],
}> => {

    const declarations: ____Declaration[] = [];
    const lawRefs: ____LawRef[] = [];
    const errors: ErrorMessage[] = [];

    {
        const result = processLawRef(
            elToBeModified,
            sentenceEnv,
            sentenceEnvsStruct,
            pointerEnvsStruct,
            lawTitleLength,
            lawTitleByLawNum,
        );
        if (result){
            declarations.push(...result.value.declarations);
            lawRefs.push(...result.value.lawRefs);
            errors.push(...result.errors);
        }
    }

    {
        const result = processNameInline(
            elToBeModified,
            sentenceEnv,
            sentenceEnvsStruct,
            pointerEnvsStruct,
        );
        if (result){
            declarations.push(...result.value.declarations);
            errors.push(...result.errors);
        }
    }


    for (const child of elToBeModified.children) {
        if (typeof child === "string") {
            continue;

        } else if (isIgnoreAnalysis(child)) {
            continue;

        } else if (child instanceof ____LawRef) {
            continue;

        } else {
            const detectLawnameResult = detectDeclarationsByEL(
                child as std.StdEL | std.__EL,
                sentenceEnv,
                sentenceEnvsStruct,
                pointerEnvsStruct,
                lawTitleLength,
                lawTitleByLawNum,
            );
            declarations.push(...detectLawnameResult.value.declarations);
            lawRefs.push(...detectLawnameResult.value.lawRefs);
            errors.push(...detectLawnameResult.errors);

        }

    }


    return { value: { declarations, lawRefs }, errors };
};


export const detectDeclarationsBySentence = (
    sentenceEnv: SentenceEnv,
    sentenceEnvsStruct: SentenceEnvsStruct,
    pointerEnvsStruct: PointerEnvsStruct,
    lawTitleLength: (lawNum: string) => number | null,
    lawTitleByLawNum: LawTitleByLawNum | null = null,
    lawNumsByLawTitle: LawNumsByLawTitle | null = null,
): WithErrorValue<{
    declarations: ____Declaration[],
    lawRefs: ____LawRef[],
}> => {

    const declarations: ____Declaration[] = [];
    const lawRefs: ____LawRef[] = [];
    const errors: ErrorMessage[] = [];

    splitQuotelessNames(sentenceEnv.el);

    {
        const result = processNameList(
            sentenceEnv,
            sentenceEnvsStruct,
            pointerEnvsStruct,
            lawNumsByLawTitle,
        );
        if (result){
            declarations.push(...result.value);
            errors.push(...result.errors);
        }
    }

    {
        const result = detectDeclarationsByEL(
            sentenceEnv.el,
            sentenceEnv,
            sentenceEnvsStruct,
            pointerEnvsStruct,
            lawTitleLength,
            lawTitleByLawNum,
        );
        if (result){
            declarations.push(...result.value.declarations);
            lawRefs.push(...result.value.lawRefs);
            errors.push(...result.errors);
        }
    }


    return { value: { declarations, lawRefs }, errors };
};


export const detectDeclarations = (
    sentenceEnvsStruct: SentenceEnvsStruct,
    pointerEnvsStruct: PointerEnvsStruct,
    lawTitleLength: (lawNum: string) => number | null,
    lawNumsByLawTitle: LawNumsByLawTitle | null = null,
    lawTitleByLawNum: LawTitleByLawNum | null = null,
): WithErrorValue<{
    declarations: Declarations,
    lawRefByDeclarationID: Map<string, ____LawRef>,
    lawRefs: ____LawRef[],
}> => {

    const declarations = new Declarations();
    const lawRefByDeclarationID: Map<string, ____LawRef> = new Map();
    const lawRefs: ____LawRef[] = [];
    const errors: ErrorMessage[] = [];

    for (const sentenceEnv of sentenceEnvsStruct.sentenceEnvs) {
        const result = detectDeclarationsBySentence(sentenceEnv, sentenceEnvsStruct, pointerEnvsStruct, lawTitleLength, lawTitleByLawNum, lawNumsByLawTitle);
        if (result){
            for (const declaration of result.value.declarations) declarations.add(declaration);
            for (const lawRef of result.value.lawRefs) {
                lawRefs.push(lawRef);
                if (lawRef.attr.includingDeclarationID) {
                    lawRefByDeclarationID.set(lawRef.attr.includingDeclarationID, lawRef);
                }
                sentenceEnv.addPointerLike({
                    textRange: sentenceEnv.textRageOfEL(lawRef),
                    pointerLike: lawRef,
                });
            }
            errors.push(...result.errors);
        }
    }

    {
        const result = processLawTitleAlias(sentenceEnvsStruct, declarations, lawRefs, lawNumsByLawTitle, lawTitleByLawNum);
        errors.push(...result.errors);
        const addedLawRefs = new Set(lawRefs);
        for (const { lawRef, declarationID, sentenceEnv } of result.value) {
            lawRefByDeclarationID.set(declarationID, lawRef);
            if (addedLawRefs.has(lawRef)) continue;
            addedLawRefs.add(lawRef);
            sentenceEnv.addPointerLike({
                textRange: sentenceEnv.textRageOfEL(lawRef),
                pointerLike: lawRef,
            });
        }
    }

    {
        const result = processAmbiguousNameInline(sentenceEnvsStruct, declarations, pointerEnvsStruct);
        errors.push(...result.errors);
        for (const declaration of result.value.toAddDeclarations) declarations.add(declaration);
    }
    return { value: { declarations, lawRefByDeclarationID, lawRefs }, errors };
};

export default detectDeclarations;
