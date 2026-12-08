import { __Parentheses, __Text } from "../../node/el/controls/index.ts";
import type { EL } from "../../node/el/index.ts";
import { sliceTextEL } from "../common/inlineTextRun.ts";

/**
 * A name declared without square brackets at the end of round parentheses.
 * e.g. "（以下法という。）", "（以下単に法といふ。）", "（昭和二十二年法律第百四十一号。以下法という。）"
 */
const reQuotelessNameDeclaration = /^(?<following>.*以下(?:単に)?)(?<name>[\p{Script=Han}\p{Script=Katakana}ー・]+?)(?<teiu>と(?:いう|いふ)。?)$/u;

export const reTeiuText = /^と(?:いう|いふ)。?$/;

/**
 * The words following the name in square brackets.
 * e.g. "という。", "といふ。", "ト謂フ", "ト称ス" (e.g. "（平成十三年国土交通省令第百五十一号以下「鉄道技術基準省令」ト謂フ）")
 */
export const reTeiuAfterSquareName = /^(?:と(?:いう|いふ)|ト(?:謂|云|言)フ|ト称ス)/;

/**
 * The whole words following the name at the end of parentheses.
 * The words may be split into elements (e.g. "ト" and "フ" of "ト謂フ" may be detected as PointerRanges like "イ").
 */
export const reTeiuAtEnd = /^(?:と(?:いう|いふ)|ト(?:謂|云|言)フ|ト称ス)?。?$/;

/**
 * Split the text of a name declared without square brackets, so that the name is an element by itself,
 * in the same way as a name in square brackets (e.g. "以下「法」という。").
 * e.g. "（以下法という。）" → "（" + "以下" + "法" + "という。" + "）"
 *
 * Only the text at the end of round parentheses is split, since the declaration without square brackets
 * is distinguished from the text only by being the whole remaining content of the parentheses.
 */
export const splitQuotelessNames = (el: EL): void => {
    for (const child of el.children) {
        if (typeof child === "string") continue;
        splitQuotelessNames(child);
    }
    if (!(el instanceof __Parentheses && el.attr.type === "round")) return;

    const children = el.content.children;
    const last = children[children.length - 1];
    if (!(last instanceof __Text)) return;
    const match = reQuotelessNameDeclaration.exec(last.text());
    if (!match?.groups) return;

    const { following, name } = match.groups;
    const nameStart = following.length;
    const nameEnd = nameStart + name.length;
    children.splice(
        children.length - 1,
        1,
        sliceTextEL(last, 0, nameStart),
        sliceTextEL(last, nameStart, nameEnd),
        sliceTextEL(last, nameEnd, last.text().length),
    );
};

export const isQuotelessName = (el: unknown, next: unknown): el is __Text => (
    (el instanceof __Text)
    && (next instanceof __Text)
    && reTeiuText.test(next.text())
);
