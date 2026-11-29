import * as std from "../../law/std/index.ts";
import { EL } from "../../node/el/index.ts";
import { __Text } from "../../node/el/controls/index.ts";
import type { SentenceEnv } from "../../node/container/sentenceEnv.ts";
import { textOfSentenceText } from "../../node/container/sentenceEnv.ts";

/**
 * An inline element whose text is a plain part of the sentence text.
 *
 * A name (a law title, a keyword, etc.) written in the sentence may be split into these elements,
 * e.g. `激<Ruby>甚<Rt>じん</Rt></Ruby>災害に対処するための特別の財政援助等に関する法律`
 * (including a Ruby), or `<Ruby>泡<Rt>あわ</Rt></Ruby>消火薬剤` (a Ruby at the start).
 * (Emphasis dots may also be written as a Ruby, e.g. `<Ruby>…<Rt>ヽ</Rt></Ruby>`.)
 * (The same elements as the law title candidates of $lawRef.)
 *
 * The text of a Ruby is its base text without Rt (see textOfSentenceText),
 * which is consistent with the sentence text and the names of the declarations.
 */
export type InlineTextEL = __Text | std.Ruby | std.Sup | std.Sub;

export const isInlineTextEL = (el: unknown): el is InlineTextEL => (
    (el instanceof __Text)
    || (
        (el instanceof EL)
        && (std.isRuby(el) || std.isSup(el) || std.isSub(el))
    )
);

export interface InlineTextSegment {
    el: InlineTextEL,
    childIndex: number,
    text: string,
    /** The offset in the run text. */
    start: number,
    /** The offset in the run text. */
    end: number,
}

/**
 * Consecutive InlineTextEL's in the children of an element.
 * A name is searched in the run text, across the elements.
 */
export interface InlineTextRun {
    segments: InlineTextSegment[],
    text: string,
    /** The position of the run in the sentence text. */
    textRange: [start: number, end: number],
    firstChildIndex: number,
    lastChildIndex: number,
}

const makeRun = (
    parent: EL,
    firstChildIndex: number,
    lastChildIndex: number,
    sentenceEnv: SentenceEnv,
): InlineTextRun | null => {
    const firstRange = sentenceEnv.textRageOfEL(parent.children[firstChildIndex] as EL);
    if (!firstRange) return null;

    const segments: InlineTextSegment[] = [];
    let offset = 0;
    for (let childIndex = firstChildIndex; childIndex <= lastChildIndex; childIndex++) {
        const el = parent.children[childIndex] as InlineTextEL;
        const text = textOfSentenceText(el);
        segments.push({ el, childIndex, text, start: offset, end: offset + text.length });
        offset += text.length;
    }

    return {
        segments,
        text: segments.map(s => s.text).join(""),
        textRange: [firstRange[0], firstRange[0] + offset],
        firstChildIndex,
        lastChildIndex,
    };
};

/**
 * Get the run of InlineTextEL's ending at the child (inclusive), e.g. the text immediately preceding parentheses.
 * Returns null if the child is not an InlineTextEL.
 */
export const getInlineTextRunEndingAt = (
    parent: EL,
    lastChildIndex: number,
    sentenceEnv: SentenceEnv,
): InlineTextRun | null => {
    if (!isInlineTextEL(parent.children[lastChildIndex])) return null;
    let firstChildIndex = lastChildIndex;
    while (0 < firstChildIndex && isInlineTextEL(parent.children[firstChildIndex - 1])) firstChildIndex--;
    return makeRun(parent, firstChildIndex, lastChildIndex, sentenceEnv);
};

/**
 * Get all the (maximal) runs of InlineTextEL's in the children of the element.
 */
export const getInlineTextRuns = (
    parent: EL,
    sentenceEnv: SentenceEnv,
): InlineTextRun[] => {
    const runs: InlineTextRun[] = [];
    for (let childIndex = 0; childIndex < parent.children.length; childIndex++) {
        if (!isInlineTextEL(parent.children[childIndex])) continue;
        let lastChildIndex = childIndex;
        while (lastChildIndex + 1 < parent.children.length && isInlineTextEL(parent.children[lastChildIndex + 1])) lastChildIndex++;
        const run = makeRun(parent, childIndex, lastChildIndex, sentenceEnv);
        if (run) runs.push(run);
        childIndex = lastChildIndex;
    }
    return runs;
};

export const sliceTextEL = (textEL: __Text, start: number, end: number): __Text => {
    return new __Text(
        textEL.text().slice(start, end),
        textEL.range && [textEL.range[0] + start, textEL.range[0] + end],
    );
};

/**
 * Whether the run can be split at the offset (in the run text).
 * A __Text can be split anywhere, while a Ruby, Sup or Sub cannot be split in the middle.
 */
export const canSplitInlineTextRunAt = (run: InlineTextRun, offset: number): boolean => (
    run.segments.every(s => (
        (offset <= s.start)
        || (s.end <= offset)
        || (s.el instanceof __Text)
    ))
);

/**
 * Split the run at the range [start, end) (offsets in the run text).
 * The original elements are kept (a __Text at a boundary is split),
 * so that the text and the structure of the law are not changed by wrapping the inner elements.
 *
 * Returns null if a boundary is in the middle of a Ruby, Sup or Sub.
 */
export const splitInlineTextRun = (
    run: InlineTextRun,
    start: number,
    end: number,
): { before: InlineTextEL[], inner: InlineTextEL[], after: InlineTextEL[] } | null => {
    if (!canSplitInlineTextRunAt(run, start) || !canSplitInlineTextRunAt(run, end)) return null;

    const before: InlineTextEL[] = [];
    const inner: InlineTextEL[] = [];
    const after: InlineTextEL[] = [];

    for (const segment of run.segments) {
        if (segment.end <= start) {
            before.push(segment.el);
        } else if (end <= segment.start) {
            after.push(segment.el);
        } else if (segment.el instanceof __Text) {
            const innerStart = Math.max(start, segment.start) - segment.start;
            const innerEnd = Math.min(end, segment.end) - segment.start;
            if (0 < innerStart) before.push(sliceTextEL(segment.el, 0, innerStart));
            inner.push(
                (innerStart === 0 && innerEnd === segment.text.length)
                    ? segment.el
                    : sliceTextEL(segment.el, innerStart, innerEnd),
            );
            if (innerEnd < segment.text.length) after.push(sliceTextEL(segment.el, innerEnd, segment.text.length));
        } else {
            inner.push(segment.el);
        }
    }

    return { before, inner, after };
};

/**
 * The source range of the elements.
 */
export const rangeOfELs = (els: EL[]): [start: number, end: number] | null => {
    const first = els[0]?.range;
    const last = els[els.length - 1]?.range;
    return (first && last) ? [first[0], last[1]] : null;
};
