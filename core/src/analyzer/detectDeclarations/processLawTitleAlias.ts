import type { WithErrorValue } from "../../parser/std/util.ts";
import type { ErrorMessage } from "../../parser/cst/error.ts";
import { __Parentheses, __Text, ____Declaration, ____LawRef, ____PointerRanges } from "../../node/el/controls/index.ts";
import type { DeclarationValue } from "../../node/el/controls/declaration.ts";
import type { SentenceEnv, SentenceTextRange } from "../../node/container/sentenceEnv.ts";
import * as std from "../../law/std/index.ts";
import type { SentenceEnvsStruct } from "../getSentenceEnvs.ts";
import type { Declarations } from "../common/declarations.ts";
import { isIgnoreAnalysis } from "../common/index.ts";
import type { EL } from "../../node/el/index.ts";

export type LawNumsByLawTitle = (lawTitle: string) => readonly string[];

export interface LawTitleAliasLawRef {
    lawRef: ____LawRef,
    declarationID: string,
    sentenceEnv: SentenceEnv,
}

const reFollowingText = /^以下(?:単に)?$/;
const reInPointerRangesText = /^において(?:単に)?$/;
const reTeiuText = /^という。?$/;

class LawTitleResolver {
    private lawNumsByDeclaredLawTitle = new Map<string, Set<string>>();
    private referredLawNums = new Set<string>();

    public constructor(
        declarations: Declarations,
        lawRefs: readonly ____LawRef[],
        private lawNumsByLawTitle: LawNumsByLawTitle | null,
        private ownLawNum: string | null,
    ) {
        for (const declaration of declarations.values()) {
            if (declaration.attr.type !== "LawTitle") continue;
            const value = declaration.value;
            if (!value || value.isCandidate) continue;
            const lawNums = this.lawNumsByDeclaredLawTitle.get(declaration.attr.name);
            if (lawNums) {
                lawNums.add(value.text);
            } else {
                this.lawNumsByDeclaredLawTitle.set(declaration.attr.name, new Set([value.text]));
            }
        }
        for (const lawRef of lawRefs) {
            this.referredLawNums.add(lawRef.attr.lawNum);
        }
    }

    public isLawTitle(lawTitle: string): boolean {
        return (
            this.lawNumsByDeclaredLawTitle.has(lawTitle)
            || ((this.lawNumsByLawTitle?.(lawTitle).length ?? 0) > 0)
        );
    }

    public resolve(lawTitle: string): string | null {
        const lawNum = this.resolveLawNum(lawTitle);
        if (lawNum === null || lawNum === this.ownLawNum) return null;
        return lawNum;
    }

    private resolveLawNum(lawTitle: string): string | null {
        // 1. LawTitle declared with LawNum in the same law
        //    e.g. "内閣は、電波法（昭和二十五年法律第百三十一号）..." in the enact statement
        const declaredLawNums = this.lawNumsByDeclaredLawTitle.get(lawTitle);
        if (declaredLawNums && declaredLawNums.size === 1) {
            return [...declaredLawNums][0];
        }

        // 2. LawTitle in the law list
        const listedLawNums = [...new Set(this.lawNumsByLawTitle?.(lawTitle) ?? [])];
        if (listedLawNums.length === 1) {
            return listedLawNums[0];
        } else if (listedLawNums.length > 1) {
            // Ambiguous LawTitle. Try to choose the one referred with LawNum in the same law
            //   (e.g. referred by an old LawTitle in the enact statement).
            const referred = listedLawNums.filter(lawNum => this.referredLawNums.has(lawNum));
            if (referred.length === 1) return referred[0];
        }
        return null;
    }

    public findLawTitleAtEnd(text: string): string | null {
        for (let length = text.length; length >= 2; length--) {
            const candidate = text.slice(text.length - length);
            if (this.isLawTitle(candidate)) return candidate;
        }
        return null;
    }
}

const getOwnLawNum = (sentenceEnvsStruct: SentenceEnvsStruct): string | null => {
    const rootEL = sentenceEnvsStruct.rootContainer.el;
    if (!std.isLaw(rootEL)) return null;
    const lawNum = rootEL.children.find(std.isLawNum);
    return lawNum ? lawNum.text() : null;
};

const sliceText = (textEL: __Text, start: number, end: number): __Text => {
    return new __Text(
        textEL.text().slice(start, end),
        textEL.range && [textEL.range[0] + start, textEL.range[0] + end],
    );
};

/**
 * Match the content of parentheses consisting only of the declaration of a name.
 * e.g. "以下「法」という。", "以下この条において「番号利用法」という。"
 */
const getAliasDeclarationOfParentheses = (parentheses: __Parentheses): ____Declaration | null => {
    const children = parentheses.content.children;
    let i = 0;

    const following = children[i];
    const hasFollowing = following instanceof __Text && reFollowingText.test(following.text());
    if (hasFollowing) i++;

    const pointerRanges = children[i];
    const inPointerRangesText = children[i + 1];
    const hasPointerRanges = (
        (pointerRanges instanceof ____PointerRanges)
        && (inPointerRangesText instanceof __Text)
        && reInPointerRangesText.test(inPointerRangesText.text())
    );
    if (hasPointerRanges) i += 2;

    if (!hasFollowing && !hasPointerRanges) return null;

    const nameParentheses = children[i];
    if (!(nameParentheses instanceof __Parentheses && nameParentheses.attr.type === "square")) return null;
    if (nameParentheses.content.children.length !== 1) return null;
    const declaration = nameParentheses.content.children[0];
    if (!(declaration instanceof ____Declaration) || declaration.attr.type !== "Keyword") return null;
    i++;

    const teiu = children[i];
    if (teiu instanceof __Text && reTeiuText.test(teiu.text())) i++;

    if (i !== children.length) return null;

    return declaration;
};

const toLawTitleDeclaration = (
    declaration: ____Declaration,
    lawNum: string,
    valueSentenceTextRange: SentenceTextRange,
) => {
    const value: DeclarationValue = {
        isCandidate: false,
        text: lawNum,
        sentenceTextRange: valueSentenceTextRange,
    };
    declaration.attr.type = "LawTitle";
    declaration.attr.value = JSON.stringify(value);
};

/**
 * e.g. "金融商品取引法（以下「法」という。）"
 *      → LawRef for "金融商品取引法（以下「法」という。）" and LawTitle declaration for "法"
 */
const processInlineAlias = (
    elToBeModified: std.StdEL | std.__EL,
    sentenceEnv: SentenceEnv,
    resolver: LawTitleResolver,
): LawTitleAliasLawRef[] => {
    const results: LawTitleAliasLawRef[] = [];

    for (let i = 1; i < elToBeModified.children.length; i++) {
        const parentheses = elToBeModified.children[i];
        if (!(parentheses instanceof __Parentheses && parentheses.attr.type === "round")) continue;

        const prevText = elToBeModified.children[i - 1];
        if (!(prevText instanceof __Text)) continue;

        const declaration = getAliasDeclarationOfParentheses(parentheses);
        if (!declaration) continue;

        const prevTextString = prevText.text();
        const lawTitle = resolver.findLawTitleAtEnd(prevTextString);
        if (!lawTitle) continue;

        const lawNum = resolver.resolve(lawTitle);
        if (!lawNum) continue;

        const prevTextRange = sentenceEnv.textRageOfEL(prevText);
        if (!prevTextRange) continue;

        const restLength = prevTextString.length - lawTitle.length;
        const restText = restLength > 0 ? sliceText(prevText, 0, restLength) : null;
        const lawTitleText = sliceText(prevText, restLength, prevTextString.length);

        const lawRef = new ____LawRef({
            range: (lawTitleText.range && parentheses.range) ? [lawTitleText.range[0], parentheses.range[1]] : null,
            lawNum,
            suggestedLawTitle: lawTitle,
            includingDeclarationID: declaration.attr.declarationID,
        });
        lawRef.children.push(lawTitleText, parentheses);

        elToBeModified.children.splice(
            i - 1,
            2,
            ...(restText ? [restText] : []),
            lawRef,
        );
        if (!restText) i--;

        toLawTitleDeclaration(declaration, lawNum, {
            start: { sentenceIndex: sentenceEnv.index, textOffset: prevTextRange[0] + restLength },
            end: { sentenceIndex: sentenceEnv.index, textOffset: prevTextRange[1] },
        });

        results.push({ lawRef, declarationID: declaration.attr.declarationID, sentenceEnv });
    }

    for (const child of elToBeModified.children) {
        if (typeof child === "string") continue;
        if (isIgnoreAnalysis(child)) continue;
        if (child instanceof ____LawRef) continue;
        if (child instanceof ____Declaration) continue;
        results.push(...processInlineAlias(child as std.StdEL | std.__EL, sentenceEnv, resolver));
    }

    return results;
};

const findTextELContaining = (
    el: EL,
    sentenceEnv: SentenceEnv,
    textRange: [number, number],
): { parent: EL, textEL: __Text, textELRange: [number, number] } | null => {
    for (const child of el.children) {
        if (typeof child === "string") continue;
        if (child instanceof ____LawRef || child instanceof ____Declaration) continue;
        const childRange = sentenceEnv.textRageOfEL(child);
        if (!childRange) continue;
        if (childRange[1] <= textRange[0] || textRange[1] <= childRange[0]) continue;
        if (!(childRange[0] <= textRange[0] && textRange[1] <= childRange[1])) return null;
        if (child instanceof __Text) {
            return { parent: el, textEL: child, textELRange: childRange };
        }
        return findTextELContaining(child, sentenceEnv, textRange);
    }
    return null;
};

/**
 * e.g. "「法」とは、電波法をいう。"
 *      → LawRef for "電波法" and LawTitle declaration for "法"
 */
const processDefinitionAlias = (
    declaration: ____Declaration,
    sentenceEnvsStruct: SentenceEnvsStruct,
    resolver: LawTitleResolver,
): LawTitleAliasLawRef | null => {
    if (declaration.attr.type !== "Keyword") return null;
    const value = declaration.value;
    if (!value || value.isCandidate) return null;
    const { start, end } = value.sentenceTextRange;
    if (start.sentenceIndex !== end.sentenceIndex) return null;

    const lawTitle = value.text;
    if (!resolver.isLawTitle(lawTitle)) return null;
    const lawNum = resolver.resolve(lawTitle);
    if (!lawNum) return null;

    const sentenceEnv = sentenceEnvsStruct.sentenceEnvs[start.sentenceIndex];
    if (!sentenceEnv) return null;
    if (sentenceEnv.text.slice(start.textOffset, end.textOffset) !== lawTitle) return null;

    const found = findTextELContaining(sentenceEnv.el, sentenceEnv, [start.textOffset, end.textOffset]);
    if (!found) return null;
    const { parent, textEL, textELRange } = found;

    const titleStart = start.textOffset - textELRange[0];
    const titleEnd = end.textOffset - textELRange[0];
    const textELString = textEL.text();

    const lawTitleText = sliceText(textEL, titleStart, titleEnd);
    const lawRef = new ____LawRef({
        range: lawTitleText.range,
        lawNum,
        suggestedLawTitle: lawTitle,
    });
    lawRef.children.push(lawTitleText);

    const index = (parent.children as (EL | string)[]).indexOf(textEL);
    parent.children.splice(
        index,
        1,
        ...(titleStart > 0 ? [sliceText(textEL, 0, titleStart)] : []),
        lawRef,
        ...(titleEnd < textELString.length ? [sliceText(textEL, titleEnd, textELString.length)] : []),
    );

    toLawTitleDeclaration(declaration, lawNum, value.sentenceTextRange);

    return { lawRef, declarationID: declaration.attr.declarationID, sentenceEnv };
};

/**
 * Link a name declared for a law title without LawNum to the law.
 *
 * e.g. "金融商品取引法（以下「法」という。）", "「法」とは、電波法をいう。"
 *
 * This handles only the references by a law title without LawNum, which processLawRef does not handle.
 * The references with LawNum (e.g. "電波法（昭和二十五年法律第百三十一号。以下「法」という。）")
 * are already handled by processLawRef, and are not processed again here:
 * - processLawRef generates "LawTitle" declarations, while only "Keyword" declarations are processed here.
 * - The parentheses including LawNum do not match the parentheses consisting only of the declaration of a name.
 * - The children of ____LawRef are not traversed.
 *
 * This does not search law titles everywhere in the text. Only a law title accompanied by
 * a declaration of a name ("法", "番号利用法", etc.) is processed:
 * - A law title immediately followed by parentheses consisting only of the declaration of a name
 *   (e.g. "金融商品取引法（以下「法」という。）"). The law title is searched only at the end of the text
 *   preceding the parentheses.
 * - A "Keyword" declaration whose value is exactly a law title (e.g. "「法」とは、電波法をいう。").
 * A law title without such a declaration (e.g. "金融商品取引法第二条") is not processed here.
 *
 * The LawNum is searched in the following order:
 * 1. LawTitle declarations with LawNum in the same law
 * 2. the law list (only if the LawTitle is unique, or can be chosen by the LawNum's referred in the same law)
 */
export const processLawTitleAlias = (
    sentenceEnvsStruct: SentenceEnvsStruct,
    declarations: Declarations,
    lawRefs: readonly ____LawRef[],
    lawNumsByLawTitle: LawNumsByLawTitle | null,
): WithErrorValue<LawTitleAliasLawRef[]> => {
    const errors: ErrorMessage[] = [];
    const results: LawTitleAliasLawRef[] = [];

    const resolver = new LawTitleResolver(
        declarations,
        lawRefs,
        lawNumsByLawTitle,
        getOwnLawNum(sentenceEnvsStruct),
    );

    for (const sentenceEnv of sentenceEnvsStruct.sentenceEnvs) {
        results.push(...processInlineAlias(sentenceEnv.el, sentenceEnv, resolver));
    }

    for (const declaration of declarations.values()) {
        const result = processDefinitionAlias(declaration, sentenceEnvsStruct, resolver);
        if (result) results.push(result);
    }

    return { value: results, errors };
};

export default processLawTitleAlias;
