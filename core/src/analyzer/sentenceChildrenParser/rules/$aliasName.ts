import { __Parentheses, __Text } from "../../../node/el/controls/index.ts";
import type { EL } from "../../../node/el/index.ts";
import { isInlineTextEL } from "../../common/inlineTextRun.ts";
import { reTeiuAfterSquareName, reTeiuText } from "../../detectDeclarations/splitQuotelessName.ts";
import factory from "../factory.ts";
import type { ValueRule } from "../util.ts";

/**
 * The name in a declaration of a name.
 * - square: in square brackets (e.g. "以下「法」という。")
 * - quoteless: without square brackets (e.g. "以下法という。", split by splitQuotelessNames)
 */
export type AliasName =
    | { kind: "square", parentheses: __Parentheses }
    | { kind: "quoteless", text: __Text };

export const $aliasName: ValueRule<AliasName> = factory
    .withName("aliasName")
    .choice(c => c
        .or(r => r
            .sequence(s => s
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
                , "parentheses")
                .andOmit(r => r
                    .zeroOrOne(r => r
                        .oneMatch(({ item }) => {
                            if (
                                (item instanceof __Text)
                                && reTeiuAfterSquareName.test(item.text())
                            ) { return item; } else { return null; }
                        })
                    )
                )
                .action(({ parentheses }) => ({ kind: "square", parentheses }) as const)
            )
        )
        .or(r => r
            .sequence(s => s
                .and(r => r
                    .oneMatch(({ item }) => {
                        if (item instanceof __Text) { return item; } else { return null; }
                    })
                , "text")
                .andOmit(r => r
                    .oneMatch(({ item }) => {
                        if (
                            (item instanceof __Text)
                            && reTeiuText.test(item.text())
                        ) { return item; } else { return null; }
                    })
                )
                .action(({ text }) => ({ kind: "quoteless", text }) as const)
            )
        )
    )
    ;

/** The element covering the name text (for the text range of the name). */
export const aliasNameEL = (name: AliasName): EL => (
    name.kind === "square" ? name.parentheses.content : name.text
);

/** The element covering the name including the square brackets (for the start of the scope following the name). */
export const aliasNameOuterEL = (name: AliasName): EL => (
    name.kind === "square" ? name.parentheses : name.text
);

export const aliasNameChildren = (name: AliasName): EL[] => (
    name.kind === "square" ? [...name.parentheses.content.children] : [name.text]
);

/**
 * Replace the name with the declaration.
 * @param parent - The element including the name without square brackets as a child.
 */
export const replaceAliasNameWith = (name: AliasName, parent: EL, declaration: EL): void => {
    if (name.kind === "square") {
        name.parentheses.content.children.splice(0, name.parentheses.content.children.length, declaration as never);
    } else {
        const index = parent.children.indexOf(name.text);
        if (index >= 0) parent.children.splice(index, 1, declaration);
    }
};

export default $aliasName;
