import { lawTypeTextOf } from "./lawNum.ts";

export const lawKindWords = ["法律", "政令", "勅令", "省令", "府令", "規則", "規程", "法", "令"] as const;
export type LawKindWord = (typeof lawKindWords)[number];

export const isLawKindWord = (text: string): text is LawKindWord => (lawKindWords as readonly string[]).includes(text);

const ptnEndsWithKindWord: Record<LawKindWord, RegExp> = {
    法律: /法(?:律)?$/,
    法: /法(?:律)?$/,
    政令: /政令$/,
    勅令: /勅令$/,
    省令: /省令$/,
    府令: /府令$/,
    令: /令$/,
    規則: /規則$/,
    規程: /規程$/,
};

const ptnContradictingName: Partial<Record<LawKindWord, RegExp>> = {
    法律: /令$/,
    法: /令$/,
    政令: /法(?:律)?$/,
    勅令: /法(?:律)?$/,
    省令: /法(?:律)?$/,
    府令: /法(?:律)?$/,
    令: /法(?:律)?$/,
};

export const isReferredByLawKindWord = (kindWord: LawKindWord, writtenLawName: string, lawNum: string): boolean => {
    if (ptnContradictingName[kindWord]?.test(writtenLawName)) return false;
    const ptn = ptnEndsWithKindWord[kindWord];
    return ptn.test(writtenLawName) || ptn.test(lawTypeTextOf(lawNum) ?? "");
};
