import type { WithErrorValue } from "../../parser/std/util.ts";
import { ErrorMessage } from "../../parser/cst/error.ts";
import { __Text, ____Declaration } from "../../node/el/controls/index.ts";
import type { DeclarationValue } from "../../node/el/controls/declaration.ts";
import $nameInline from "../sentenceChildrenParser/rules/$nameInline.ts";
import { initialEnv } from "../sentenceChildrenParser/env.ts";
import type { AliasName } from "../sentenceChildrenParser/rules/$aliasName.ts";
import { aliasNameChildren, aliasNameEL, aliasNameOuterEL, replaceAliasNameWith } from "../sentenceChildrenParser/rules/$aliasName.ts";
import type { SentenceChildEL } from "../../node/cst/inline.ts";
import type { SentenceEnv, SentenceTextRange } from "../../node/container/sentenceEnv.ts";
import { toSentenceTextRanges } from "../../node/container/sentenceEnv.ts";
import type * as std from "../../law/std/index.ts";
import type { SentenceEnvsStruct } from "../getSentenceEnvs.ts";
import getScope from "../pointerEnvs/getScope.ts";
import type { PointerEnvsStruct } from "../pointerEnvs/getPointerEnvs.ts";

const getDefinitionValue = (
    parent: std.StdEL | std.__EL,
    aliasName: AliasName,
    sentenceEnv: SentenceEnv,
): DeclarationValue | null => {
    if (parent !== sentenceEnv.el || aliasName.kind !== "square") return null;
    const children = parent.children;
    const afterName = children[children.indexOf(aliasName.parentheses) + 1];
    const last = children[children.length - 1];
    if (!(afterName instanceof __Text) || !(last instanceof __Text) || afterName === last) return null;
    const afterNameMatch = /^とは、/.exec(afterName.text());
    const lastMatch = /をいう。$/.exec(last.text());
    if (!afterNameMatch || !lastMatch) return null;

    const afterNameRange = sentenceEnv.textRageOfEL(afterName);
    const lastRange = sentenceEnv.textRageOfEL(last);
    if (!afterNameRange || !lastRange) return null;
    const valueTextRange = [afterNameRange[0] + afterNameMatch[0].length, lastRange[1] - lastMatch[0].length] as const;
    if (valueTextRange[0] >= valueTextRange[1]) return null;

    return {
        isCandidate: false,
        text: sentenceEnv.text.slice(...valueTextRange),
        sentenceTextRange: {
            start: { sentenceIndex: sentenceEnv.index, textOffset: valueTextRange[0] },
            end: { sentenceIndex: sentenceEnv.index, textOffset: valueTextRange[1] },
        },
    };
};

export const processNameInline = (
    elToBeModified: std.StdEL | std.__EL,
    sentenceEnv: SentenceEnv,
    sentenceEnvsStruct: SentenceEnvsStruct,
    pointerEnvsStruct: PointerEnvsStruct,
): (
    WithErrorValue<{
        declarations: ____Declaration[],
    }>
) => {
    const errors: ErrorMessage[] = [];
    const declarations: ____Declaration[] = [];

    for (let i = 0; i < elToBeModified.children.length; i++) {
        const result = $nameInline.match(
            i,
            (elToBeModified.children as SentenceChildEL[]),
            initialEnv({ target: "" }),
        );

        if (result.ok) {
            const { name: aliasName, following, pointerRanges } = result.value.value;
            const nameEL = aliasNameEL(aliasName);

            if (pointerRanges) getScope({ pointerRangesToBeModified: pointerRanges, pointerEnvsStruct });

            errors.push(...result.value.errors);

            const followingStartPos = following ? {
                sentenceIndex: sentenceEnv.index,
                textOffset: sentenceEnv.textRageOfEL(aliasNameOuterEL(aliasName))?.[1] ?? 0,
            } : null;

            const scope = toSentenceTextRanges(
                pointerRanges?.targetContainerIDRanges ?? null,
                sentenceEnvsStruct,
                followingStartPos,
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

            const nameTextRange = sentenceEnv.textRageOfEL(nameEL);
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

            // The name is the sentence text in the name range (excluding Rt of a Ruby),
            // which is consistent with nameSentenceTextRange and the VarRef matching.
            // (e.g. "以下「<Ruby>牽<Rt>けん</Rt></Ruby>引自動車」という。" -> "牽引自動車", not "牽けん引自動車")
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

            const declarationID = `decl-sentence_${sentenceEnv.index}-text_${nameTextRange[0]}_${nameTextRange[1]}`;

            const declaration = new ____Declaration({
                declarationID,
                type: "Keyword",
                name,
                value: getDefinitionValue(elToBeModified, aliasName, sentenceEnv) ?? {
                    isCandidate: true,
                    sentenceTextRange: {
                        start: {
                            sentenceIndex: sentenceEnv.index,
                            textOffset: 0,
                        },
                        end: {
                            sentenceIndex: sentenceEnv.index,
                            textOffset: sentenceEnv.textRageOfEL(pointerRanges ?? aliasNameOuterEL(aliasName))?.[0] ?? 0,
                        },
                    },
                },
                scope: scope,
                nameSentenceTextRange,
                range: nameEL.range,
                children: aliasNameChildren(aliasName) as (string | std.Ruby | std.Sup | std.Sub | std.__EL)[],
            });
            declarations.push(declaration);

            replaceAliasNameWith(aliasName, elToBeModified, declaration);
        }
    }

    return {
        value: { declarations },
        errors,
    };
};
