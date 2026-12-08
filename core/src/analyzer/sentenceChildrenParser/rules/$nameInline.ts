// import * as std from "../../../law/std/index.ts";
import { __Text, ____PointerRanges } from "../../../node/el/controls/index.ts";
import type { AliasName } from "./$aliasName.ts";
import $aliasName from "./$aliasName.ts";
import factory from "../factory.ts";
import type { WithErrorRule } from "../util.ts";

export const $nameInline: WithErrorRule<{
    name: AliasName,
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
            .ref(() => $aliasName)
        , "name")
        .action(({ following, pointerRanges, name }) => {
            const value = {
                following: Boolean(following),
                pointerRanges,
                name,
            };
            return { value, errors: [] };
        })
    )
    ;

export default $nameInline;
