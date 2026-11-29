import { assert } from "chai";
import { parse } from "../../parser/lawtext.ts";
import getSentenceEnvs from "../getSentenceEnvs.ts";
import type { EL } from "../../node/el/index.ts";
import * as std from "../../law/std/index.ts";
import { canSplitInlineTextRunAt, getInlineTextRunEndingAt, getInlineTextRuns, splitInlineTextRun } from "./inlineTextRun.ts";

/** Get the sentence whose text (without Rt) starts with the prefix. */
const getSentence = (lawtext: string, textPrefix: string) => {
    const law = parse(lawtext).value;
    const sentenceEnvsStruct = getSentenceEnvs(law);
    const sentenceEnv = sentenceEnvsStruct.sentenceEnvs.find(se => se.text.startsWith(textPrefix));
    if (!sentenceEnv) throw new Error(`Sentence not found: ${textPrefix}`);
    return sentenceEnv;
};

const describeELs = (els: EL[]) => els.map(el => [el.tag, el.text()]);

describe("Test inlineTextRun", () => {

    it("Success case: run including a Ruby of multiple characters", () => {
        /* eslint-disable no-irregular-whitespace */
        const sentenceEnv = getSentence(`\
  （<Ruby>臥梁<Rt>がりよう</Rt></Ruby>）
第五十六条　組積造の壁には、その各階の壁頂（切妻壁がある場合においては、その切妻壁の壁頂）に鉄骨造又は鉄筋コンクリート造の<Ruby>臥梁<Rt>がりよう</Rt></Ruby>を設けなければならない。ただし、その壁頂に鉄筋コンクリート造の屋根版、床版等が接着する場合又は階数が一の建築物で壁の厚さが壁の高さの十分の一以上の場合若しくは壁の長さが五メートル以下の場合においては、この限りでない。
`, "組積造の壁には、");
        const sentence = sentenceEnv.el as EL;
        const lastChildIndex = sentence.children.length - 1;

        const run = getInlineTextRunEndingAt(sentence, lastChildIndex, sentenceEnv);
        assert.isNotNull(run);
        if (!run) return;

        // The run stops at the parentheses, and the text of the Ruby is its base text without Rt.
        assert.deepStrictEqual(
            run.segments.map(s => [s.el.tag, s.text, s.start, s.end]),
            [
                ["__Text", "に鉄骨造又は鉄筋コンクリート造の", 0, 16],
                ["Ruby", "臥梁", 16, 18],
                ["__Text", "を設けなければならない。", 18, 30],
            ],
        );
        assert.strictEqual(run.text, sentenceEnv.text.slice(run.textRange[0], run.textRange[1]));
        assert.strictEqual(run.textRange[1], sentenceEnv.text.length);
        assert.deepStrictEqual(getInlineTextRuns(sentence, sentenceEnv).map(r => r.text), [
            "組積造の壁には、その各階の壁頂",
            run.text,
        ]);

        // A Ruby cannot be split in the middle, while a __Text can.
        assert.isTrue(canSplitInlineTextRunAt(run, 6));
        assert.isTrue(canSplitInlineTextRunAt(run, 16));
        assert.isFalse(canSplitInlineTextRunAt(run, 17));
        assert.isTrue(canSplitInlineTextRunAt(run, 18));

        // "鉄筋コンクリート造の臥梁": the Ruby is kept, and the __Text at the boundary is split.
        const split = splitInlineTextRun(run, 6, 18);
        assert.isNotNull(split);
        if (!split) return;
        assert.deepStrictEqual(describeELs(split.before), [["__Text", "に鉄骨造又は"]]);
        assert.deepStrictEqual(describeELs(split.inner), [["__Text", "鉄筋コンクリート造の"], ["Ruby", "臥梁がりよう"]]);
        assert.strictEqual(split.inner[1], run.segments[1].el);
        // The __Text not at the boundary is kept as it is.
        assert.deepStrictEqual(describeELs(split.after), [["__Text", "を設けなければならない。"]]);
        assert.strictEqual(split.after[0], run.segments[2].el);
        // The source ranges of the split __Text's are consistent.
        const [beforeText] = split.before;
        const [innerText] = split.inner;
        assert.deepStrictEqual(beforeText.range?.[1], innerText.range?.[0]);

        // "梁を設けなければならない。" (starting in the middle of the Ruby) cannot be split out.
        assert.isNull(splitInlineTextRun(run, 17, 30));
    });

    it("Success case: run starting with a Ruby", () => {
        /* eslint-disable no-irregular-whitespace */
        const sentenceEnv = getSentence(`\
  （<Ruby>賭<Rt>と</Rt></Ruby>博）
第百八十五条　<Ruby>賭<Rt>と</Rt></Ruby>博をした者は、五十万円以下の罰金又は科料に処する。ただし、一時の娯楽に供する物を<Ruby>賭<Rt>か</Rt></Ruby>けたにとどまるときは、この限りでない。
`, "賭博をした者は、");
        const sentence = sentenceEnv.el as EL;
        assert.isTrue(std.isRuby(sentence.children[0] as EL));

        const run = getInlineTextRunEndingAt(sentence, sentence.children.length - 1, sentenceEnv);
        assert.deepStrictEqual(run?.segments.map(s => s.el.tag), ["Ruby", "__Text"]);
        assert.deepStrictEqual(run?.textRange, [0, sentenceEnv.text.length]);

        // The run starting with the Ruby can be split at its start.
        const split = run && splitInlineTextRun(run, 0, 2);
        assert.deepStrictEqual(split && describeELs(split.before), []);
        assert.deepStrictEqual(split && describeELs(split.inner), [["Ruby", "賭と"], ["__Text", "博"]]);
        assert.deepStrictEqual(split && describeELs(split.after), [["__Text", "をした者は、五十万円以下の罰金又は科料に処する。"]]);
    });
});
