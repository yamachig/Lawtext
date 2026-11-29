import type { WithErrorValue } from "../../parser/std/util.ts";
import { ErrorMessage } from "../../parser/cst/error.ts";
import { ____Declaration } from "../../node/el/controls/index.ts";
import $nameInline from "../sentenceChildrenParser/rules/$nameInline.ts";
import { initialEnv } from "../sentenceChildrenParser/env.ts";
import type { SentenceChildEL } from "../../node/cst/inline.ts";
import type { SentenceEnv, SentenceTextRange } from "../../node/container/sentenceEnv.ts";
import { toSentenceTextRanges } from "../../node/container/sentenceEnv.ts";
import type * as std from "../../law/std/index.ts";
import type { SentenceEnvsStruct } from "../getSentenceEnvs.ts";
import getScope from "../pointerEnvs/getScope.ts";
import type { PointerEnvsStruct } from "../pointerEnvs/getPointerEnvs.ts";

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
            const { nameSquareParentheses, following, pointerRanges } = result.value.value;

            if (pointerRanges) getScope({ pointerRangesToBeModified: pointerRanges, pointerEnvsStruct });

            errors.push(...result.value.errors);

            const followingStartPos = following ? {
                sentenceIndex: sentenceEnv.index,
                textOffset: sentenceEnv.textRageOfEL(nameSquareParentheses)?.[1] ?? 0,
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

            const nameTextRange = sentenceEnv.textRageOfEL(nameSquareParentheses.content);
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
                value: {
                    isCandidate: true,
                    sentenceTextRange: {
                        start: {
                            sentenceIndex: sentenceEnv.index,
                            textOffset: 0,
                        },
                        end: {
                            sentenceIndex: sentenceEnv.index,
                            textOffset: sentenceEnv.textRageOfEL(pointerRanges ?? nameSquareParentheses)?.[0] ?? 0,
                        },
                    },
                },
                scope: scope,
                nameSentenceTextRange,
                range: nameSquareParentheses.content.range,
                children: [...nameSquareParentheses.content.children] as (string | std.Ruby | std.Sup | std.Sub | std.__EL)[],
            });
            declarations.push(declaration);

            nameSquareParentheses.content.children.splice(
                0,
                nameSquareParentheses.content.children.length,
                declaration,
            );
        }
    }

    return {
        value: { declarations },
        errors,
    };
};
