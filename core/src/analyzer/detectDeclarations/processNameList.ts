import type { WithErrorValue } from "../../parser/std/util.ts";
import { ErrorMessage } from "../../parser/cst/error.ts";
import { ____PointerRanges, __Parentheses, __Text, ____Declaration } from "../../node/el/controls/index.ts";
import $nameListHead, { reLawTitleNameListHead } from "../sentenceChildrenParser/rules/$nameListHead.ts";
import { initialEnv } from "../sentenceChildrenParser/env.ts";
import type { SentenceChildEL } from "../../node/cst/inline.ts";
import type { SentenceEnv, SentenceTextRange } from "../../node/container/sentenceEnv.ts";
import { toSentenceTextRanges } from "../../node/container/sentenceEnv.ts";
import * as std from "../../law/std/index.ts";
import type { SentenceEnvsStruct } from "../getSentenceEnvs.ts";
import getScope from "../pointerEnvs/getScope.ts";
import type { PointerEnvsStruct } from "../pointerEnvs/getPointerEnvs.ts";
import type { LawNumsByLawTitle } from "./processLawTitleAlias.ts";

/**
 * e.g. "電波法に基づく命令の規定の解釈に関しては、別に規定するもののほか、次の定義に従うものとする。"
 *
 * The scope is this law only if this law is the law in the head or an order based on it.
 * It is checked by the LawNum (not the LawTitle, since the LawTitle in the enact statement may not follow renaming):
 * - the LawNum of the law in the head is the LawNum of this law, or
 * - the LawNum of the law in the head appears in the enact statement of this law.
 */
const isLawTitleNameListHead = (
    headSentenceEnv: SentenceEnv,
    sentenceEnvsStruct: SentenceEnvsStruct,
    lawNumsByLawTitle: LawNumsByLawTitle | null,
): boolean => {
    const children = headSentenceEnv.el.children;
    if (children.length !== 1) return false;
    const child = children[0];
    if (!(child instanceof __Text)) return false;
    const match = reLawTitleNameListHead.exec(child.text());
    if (!match) return false;

    const lawNums = lawNumsByLawTitle?.(match[1]) ?? [];
    if (lawNums.length === 0) return false;

    const rootEL = sentenceEnvsStruct.rootContainer.el;
    if (!std.isLaw(rootEL)) return false;
    const ownLawNum = rootEL.children.find(std.isLawNum)?.text() ?? null;
    const enactStatementText = (rootEL.children.find(std.isLawBody)?.children ?? [])
        .filter(std.isEnactStatement)
        .map(el => el.text())
        .join("");

    return lawNums.some(lawNum => (lawNum === ownLawNum) || enactStatementText.includes(lawNum));
};

const processInlineNameList = (
    headSentenceEnv: SentenceEnv,
    sentenceEnvsStruct: SentenceEnvsStruct,
    pointerEnvsStruct: PointerEnvsStruct,
): WithErrorValue<____Declaration[]> => {
    const errors: ErrorMessage[] = [];
    const declarations: ____Declaration[] = [];
    const children = headSentenceEnv.el.children;

    const pointerRanges = children[0];
    const afterPointer = children[1];
    if (!(pointerRanges instanceof ____PointerRanges)) return { value: declarations, errors };
    if (!(afterPointer instanceof __Text) || !afterPointer.text().startsWith("において")) return { value: declarations, errors };

    getScope({ pointerRangesToBeModified: pointerRanges, pointerEnvsStruct });

    const scope = toSentenceTextRanges(
        pointerRanges.targetContainerIDRanges,
        sentenceEnvsStruct,
    );
    if (scope.length === 0) return { value: declarations, errors };

    const nameParentheses: __Parentheses[] = [];
    for (let childIndex = 2; childIndex < children.length; childIndex++) {
        const child = children[childIndex];
        if (child instanceof __Text && child.text().includes("とは")) break;
        if (child instanceof __Parentheses && child.attr.type === "square") {
            nameParentheses.push(child);
        }
    }
    if (nameParentheses.length < 2) return { value: declarations, errors };

    for (const nameParenthesis of nameParentheses.slice(1)) {
        if (nameParenthesis.content.text().length === 0) continue;

        const nameTextRange = headSentenceEnv.textRageOfEL(nameParenthesis.content);
        if (!nameTextRange) {
            errors.push(new ErrorMessage(
                "nameTextRange is null",
                [
                    nameParenthesis?.range?.[0] ?? 0,
                    nameParenthesis?.range?.[1] ?? 0,
                ],
            ));
            continue;
        }

        // The name is the sentence text in the name range (excluding Rt of a Ruby),
        // which is consistent with nameSentenceTextRange and the VarRef matching.
        const name = headSentenceEnv.text.slice(...nameTextRange);

        const nameSentenceTextRange: SentenceTextRange = {
            start: {
                sentenceIndex: headSentenceEnv.index,
                textOffset: nameTextRange[0],
            },
            end: {
                sentenceIndex: headSentenceEnv.index,
                textOffset: nameTextRange[1],
            },
        };

        const declarationID = `decl-sentence_${headSentenceEnv.index}-text_${nameSentenceTextRange.start.textOffset}_${nameSentenceTextRange.end.textOffset}`;

        const declaration = new ____Declaration({
            declarationID,
            type: "Keyword",
            name,
            value: {
                isCandidate: true,
                sentenceTextRange: {
                    start: {
                        sentenceIndex: headSentenceEnv.index,
                        textOffset: 0,
                    },
                    end: {
                        sentenceIndex: headSentenceEnv.index,
                        textOffset: 0,
                    },
                },
            },
            scope,
            nameSentenceTextRange,
            range: nameParenthesis.content.range,
            children: [...nameParenthesis.content.children] as (string | std.Ruby | std.Sup | std.Sub | std.__EL)[],
        });
        declarations.push(declaration);

        nameParenthesis.content.children.splice(
            0,
            nameParenthesis.content.children.length,
            declaration,
        );
    }

    return { value: declarations, errors };
};

export const processNameList = (
    headSentenceEnv: SentenceEnv,
    sentenceEnvsStruct: SentenceEnvsStruct,
    pointerEnvsStruct: PointerEnvsStruct,
    lawNumsByLawTitle: LawNumsByLawTitle | null = null,
): (
    WithErrorValue<____Declaration[]>
) => {
    const errors: ErrorMessage[] = [];
    const declarations: ____Declaration[] = [];

    {
        const result = processInlineNameList(
            headSentenceEnv,
            sentenceEnvsStruct,
            pointerEnvsStruct,
        );
        declarations.push(...result.value);
        errors.push(...result.errors);
    }


    const result = $nameListHead.match(
        0,
        (headSentenceEnv.el.children as SentenceChildEL[]),
        initialEnv({ target: "" }),
    );

    let headInfo: { scope: SentenceTextRange[], pointerRanges: ____PointerRanges | null } | null = null;

    if (result.ok) {
        const { pointerRanges } = result.value.value;

        if (pointerRanges) getScope({ pointerRangesToBeModified: pointerRanges, pointerEnvsStruct });

        const scope = toSentenceTextRanges(
            pointerRanges.targetContainerIDRanges,
            sentenceEnvsStruct,
        );

        if (scope.length === 0) {
            errors.push(new ErrorMessage(
                "No scope found",
                [
                    pointerRanges?.range?.[0] ?? 0,
                    pointerRanges?.range?.[1] ?? 0,
                ],
            ));
        }

        headInfo = { scope, pointerRanges };

    } else if (isLawTitleNameListHead(headSentenceEnv, sentenceEnvsStruct, lawNumsByLawTitle)) {
        // e.g. "電波法に基づく命令の規定の解釈に関しては、別に規定するもののほか、次の定義に従うものとする。"
        //      -> the scope is the whole of this law (the law or an order based on it).
        const scope: SentenceTextRange[] = [
            {
                start: {
                    sentenceIndex: sentenceEnvsStruct.rootContainer.sentenceRange[0],
                    textOffset: 0,
                },
                end: {
                    sentenceIndex: sentenceEnvsStruct.rootContainer.sentenceRange[1],
                    textOffset: 0,
                },
            },
        ];
        headInfo = { scope, pointerRanges: null };
    }

    if (headInfo) {
        const { scope, pointerRanges } = headInfo;

        for (const nameContainer of headSentenceEnv.container.children) {

            const paragraphItemSentence = nameContainer.el.children.find(std.isParagraphItemSentence);

            if (!paragraphItemSentence || paragraphItemSentence.children.length === 0) continue;

            if (paragraphItemSentence.children.every(std.isSentence)) {
                const sentence = paragraphItemSentence.children[0];
                if (sentence.children.length <= 1) continue;

                const sentenceEnv = sentenceEnvsStruct.sentenceEnvByEL.get(sentence);
                if (!sentenceEnv) continue;

                const nameChild = sentence.children[0];
                if (!(nameChild instanceof __Parentheses && nameChild.attr.type === "square")) continue;
                const afterNameChild = sentence.children[1];
                if (!(afterNameChild instanceof __Text)) continue;

                const afterNameMatch = /^とは、/.exec(afterNameChild.text());
                if (!afterNameMatch) continue;

                const lastChild = sentence.children[sentence.children.length - 1];
                if (!(lastChild instanceof __Text)) continue;
                const lastMatch = /をいう。$/.exec(lastChild.text());
                if (!lastMatch) continue;

                const nameTextRange = sentenceEnv.textRageOfEL(nameChild.content);
                if (!nameTextRange) {
                    errors.push(new ErrorMessage(
                        "nameTextRange is null",
                        [
                            pointerRanges?.range?.[0] ?? 0,
                            pointerRanges?.range?.[1] ?? 0,
                        ],
                    ));
                    continue;
                }

                // The name and the value are taken from the sentence text (excluding Rt of a Ruby),
                // so that the text and the offsets are consistent with the sentence text and the VarRef matching.
                // (e.g. "「<Ruby>尖<Rt>せん</Rt></Ruby>頭電力」とは、…をいう。" -> the name "尖頭電力", not "尖せん頭電力",
                //  and the value starts at 9, not 11 counting Rt)
                const name = sentenceEnv.text.slice(...nameTextRange);

                const nameSentenceTextRange: SentenceTextRange = {
                    start: {
                        sentenceIndex: sentenceEnv.index,
                        textOffset: nameTextRange[0],
                    },
                    end: {
                        sentenceIndex: sentenceEnv.index,
                        textOffset: nameTextRange[1],
                    },
                };

                const declarationID = `decl-sentence_${sentenceEnv.index}-text_${nameSentenceTextRange.start.textOffset}_${nameSentenceTextRange.end.textOffset}`;

                const afterNameChildTextRange = sentenceEnv.textRageOfEL(afterNameChild);
                if (!afterNameChildTextRange) continue;

                const valueTextRange = [
                    afterNameChildTextRange[0] + afterNameMatch[0].length,
                    sentenceEnv.text.length - lastMatch[0].length,
                ] as const;

                const declaration = new ____Declaration({
                    declarationID,
                    type: "Keyword",
                    name,
                    value: {
                        isCandidate: false,
                        text: sentenceEnv.text.slice(...valueTextRange),
                        sentenceTextRange: ((start, end) => ({ start: { sentenceIndex: sentenceEnv.index, textOffset: start }, end: { sentenceIndex: sentenceEnv.index, textOffset: end } }))(...valueTextRange),
                    },
                    scope: scope,
                    nameSentenceTextRange,
                    range: nameChild.content.range,
                    // Keep the original elements (including a Ruby) so that removing the declaration restores the original law.
                    children: [...nameChild.content.children] as (string | std.Ruby | std.Sup | std.Sub | std.__EL)[],
                });
                declarations.push(declaration);

                nameChild.content.children.splice(
                    0,
                    nameChild.content.children.length,
                    declaration,
                );

            } else if (paragraphItemSentence.children.every(std.isColumn)) {
                if (paragraphItemSentence.children.length !== 2) continue;
                const [nameColumn, defColumn] = paragraphItemSentence.children;

                if (nameColumn.children.length !== 1) continue;
                const nameSentence = nameColumn.children[0];
                if (!std.isSentence(nameSentence)) continue;

                const nameSentenceEnv = sentenceEnvsStruct.sentenceEnvByEL.get(nameSentence);
                if (!nameSentenceEnv) continue;

                const name = nameSentenceEnv.text;

                const nameSentenceTextRange: SentenceTextRange = {
                    start: {
                        sentenceIndex: nameSentenceEnv.index,
                        textOffset: 0,
                    },
                    end: {
                        sentenceIndex: nameSentenceEnv.index,
                        textOffset: name.length,
                    },
                };

                const declarationID = `decl-sentence_${nameSentenceEnv.index}-text_${nameSentenceTextRange.start.textOffset}_${nameSentenceTextRange.end.textOffset}`;

                const valueSentenceEnvs = defColumn.children.map(c => sentenceEnvsStruct.sentenceEnvByEL.get(c as std.Sentence)).filter(s => s) as SentenceEnv[];

                const lastValueSentenceEnv = valueSentenceEnvs[valueSentenceEnvs.length - 1];

                // Checked by the sentence text (excluding Rt of a Ruby), the same text as the value and its range.
                const lastMatch = /をいう。$/.exec(lastValueSentenceEnv.text);

                const declaration = new ____Declaration({
                    declarationID,
                    type: "Keyword",
                    name,
                    value: {
                        isCandidate: false,
                        text: valueSentenceEnvs.map(s => s.text).join("").slice(0, lastMatch ? -lastMatch[0].length : undefined),
                        sentenceTextRange: {
                            start: {
                                sentenceIndex: valueSentenceEnvs[0].index,
                                textOffset: 0,
                            },
                            end: {
                                sentenceIndex: lastValueSentenceEnv.index,
                                textOffset: lastValueSentenceEnv.text.length - (lastMatch ? lastMatch[0].length : 0),
                            },
                        },
                    },
                    scope: scope,
                    nameSentenceTextRange,
                    range: nameSentence.range,
                    children: ([...nameSentence.children] as (string | std.Ruby | std.Sup | std.Sub | std.__EL)[]),
                });
                declarations.push(declaration);

                nameSentence.children.splice(
                    0,
                    nameSentence.children.length,
                    declaration,
                );
            }
        }
    }


    return {
        value: declarations,
        errors,
    };
};
