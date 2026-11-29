// import * as std from "../../../law/std/index.ts";
import { __Parentheses, __Text, ____PointerRanges } from "../../../node/el/controls/index.ts";
import { isInlineTextEL } from "../../common/inlineTextRun.ts";
import factory from "../factory.ts";
import type { WithErrorRule } from "../util.ts";

export const $nameInline: WithErrorRule<{
    nameSquareParentheses: __Parentheses,
    following: boolean,
    pointerRanges: ____PointerRanges | null,
}> = factory
    .withName("nameInline")
    .sequence(s => s
        .and(r => r
            .zeroOrOne(r => r
                .oneMatch(({ item }) => {
                    if (
                        (item instanceof __Text)
                        && /以下(?:単に)?$/.test(item.text())
                    ) { return item; } else { return null; }
                })
            )
        , "following")
        .and(r => r
            .zeroOrOne(r => r
                .sequence(s => s
                    .and(r => r
                        .oneMatch(({ item }) => {
                            if (
                                (item instanceof ____PointerRanges)
                            ) { return item; } else { return null; }
                        })
                    )
                    .andOmit(r => r
                        .oneMatch(({ item }) => {
                            if (
                                (item instanceof __Text)
                                && /^において(?:単に)?$/.test(item.text())
                            ) { return item; } else { return null; }
                        })
                    )
                )
            )
        , "pointerRanges")
        .andOmit(r => r
            .assert(({ following, pointerRanges }) => following || pointerRanges)
        )
        .and(r => r
            .oneMatch(({ item }) => {
                if (
                    (item instanceof __Parentheses)
                    && item.attr.type === "square"
                    // The name may include a Ruby etc. (e.g. "以下「<Ruby>牽<Rt>けん</Rt></Ruby>引自動車」という。").
                    // The name text excludes Rt.
                    && item.content.children.every(isInlineTextEL)
                ) { return item; } else { return null; }
            })
        , "nameSquareParentheses")
        .andOmit(r => r
            .zeroOrOne(r => r
                .oneMatch(({ item }) => {
                    if (
                        (item instanceof __Text)
                        && /^という。/.test(item.text())
                    ) { return item; } else { return null; }
                })
            )
        )
        .action(({ following, pointerRanges, nameSquareParentheses }) => {
            const value = {
                following: Boolean(following),
                pointerRanges,
                nameSquareParentheses,
            };
            return { value, errors: [] };
        })
    )
    ;

export default $nameInline;
