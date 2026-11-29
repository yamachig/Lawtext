import { assert } from "chai";
import type * as std from "../../law/std/index.ts";
import { analyze } from "../../analyzer/index.ts";
import type { Analysis } from "../../analyzer/index.ts";
import xmlToEL from "../el/xmlToEL.ts";
import { parse } from "../../parser/lawtext.ts";
import { PointerEnv } from "./index.ts";
import { enumerateSentenceTexts, textOfSentenceText } from "../container/sentenceEnv.ts";

const analyzeXML = async (xml: string) => analyze({ elToBeModified: xmlToEL(xml) as std.StdEL | std.__EL });

const makeLawXML = (lawType: string, lawNum: string, lawTitle: string, sentences: string[]) => `\
<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<Law Era="Showa" Lang="ja" LawType="${lawType}" Num="1" Year="1">
  <LawNum>${lawNum}</LawNum>
  <LawBody>
    <LawTitle>${lawTitle}</LawTitle>
    <MainProvision>
      <Article Num="1">
        <ArticleTitle>第一条</ArticleTitle>
${sentences.map((sentence, i) => `\
        <Paragraph Num="${i + 1}">
          <ParagraphNum>${i === 0 ? "" : String.fromCharCode("０".charCodeAt(0) + i + 1)}</ParagraphNum>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">${sentence}</Sentence>
          </ParagraphSentence>
        </Paragraph>
`).join("")}\
      </Article>
    </MainProvision>
  </LawBody>
</Law>
`;

const findPointerEnvs = (result: Analysis, pointerText: string, sentenceTextIncludes: string) => (
    [...result.pointerEnvByEL.values()].filter(pointerEnv => (
        pointerEnv.pointer.text() === pointerText
        && pointerEnv.sentenceEnv.text.includes(sentenceTextIncludes)
    ))
);

const assertTextRangesConsistent = (result: Analysis) => {
    for (const sentenceEnv of result.sentenceEnvs) {
        for (const { textRange, pointerLike } of sentenceEnv.pointerLikes) {
            if (!textRange) continue;
            const el = (
                (pointerLike instanceof PointerEnv)
                    ? pointerLike.pointer
                    : Array.isArray(pointerLike)
                        ? pointerLike[0]
                        : pointerLike
            );
            const currentTextRange = sentenceEnv.textRageOfEL(el);
            if (!currentTextRange) continue; // The element was removed from the sentence (e.g. by a VarRef).
            assert.deepStrictEqual(currentTextRange, textRange, `text range of "${el.text()}" in "${sentenceEnv.text}"`);
            assert.strictEqual(
                sentenceEnv.text.slice(...currentTextRange),
                [...enumerateSentenceTexts(el)].map(textOfSentenceText).join(""),
            );
        }
    }
};

/* eslint-disable no-irregular-whitespace */
describe("Test PointerEnv.locate for SAME pointers (e.g. \"同項\")", () => {

    it("locates \"同項\" after a LawRef whose law title contains Ruby (公営住宅法)", async () => {
        const xml = makeLawXML(
            "Act",
            "昭和二十六年法律第百九十三号",
            "公営住宅法",
            ["激<Ruby>甚<Rt>じん</Rt></Ruby>災害に対処するための特別の財政援助等に関する法律（昭和三十七年法律第百五十号）第二十二条第一項の規定の適用を受けて建設をした公営住宅又は同項に規定する政令で定める地域にあつた住宅について、事業主体は、前項の規定にかかわらず、家賃を定めることができる。"],
        );

        const result = await analyzeXML(xml);

        assertTextRangesConsistent(result);

        const [samePointerEnv] = findPointerEnvs(result, "同項", "公営住宅又は同項");
        assert.exists(samePointerEnv);
        const located = samePointerEnv.located;
        assert.strictEqual(located?.type, "external");
        if (located?.type !== "external") return;
        assert.strictEqual(located.lawRef.attr.lawNum, "昭和三十七年法律第百五十号");
        assert.deepStrictEqual(located.fqPrefixFragments.map(f => f.attr.name), ["第二十二条", "第一項"]);

        const [fragment] = samePointerEnv.pointer.fragments();
        assert.strictEqual(fragment.attr.targetScope, "external");
        assert.strictEqual(fragment.attr.targetLawNum, "昭和三十七年法律第百五十号");
        assert.strictEqual(fragment.attr.targetPath, "Article=22/Paragraph=1");
    });

    it("locates \"同号\" after a LawRef whose law title contains Ruby (日本私立学校振興・共済事業団法施行令)", async () => {
        const xml = makeLawXML(
            "CabinetOrder",
            "平成九年政令第三百五十四号",
            "日本私立学校振興・共済事業団法施行令",
            [
                "この政令は、日本私立学校振興・共済事業団法（平成九年法律第四十八号。以下「法」という。）の施行に関し必要な事項を定める。",
                "法第二十三条第三項第三号の政令で定める災害は、激<Ruby>甚<Rt>じん</Rt></Ruby>災害に対処するための特別の財政援助等に関する法律（昭和三十七年法律第百五十号）第二条第一項に規定する激甚災害であって文部科学大臣が定めるものとし、同号の政令で定める私立の専修学校又は各種学校は、当該災害により被害を受けた私立の専修学校又は各種学校とする。",
            ],
        );

        const result = await analyzeXML(xml);

        assertTextRangesConsistent(result);

        const [samePointerEnv] = findPointerEnvs(result, "同号", "同号の政令");
        assert.exists(samePointerEnv);
        // "同号" refers to "第三号" of "法第二十三条第三項第三号", not to itself.
        const located = samePointerEnv.located;
        assert.strictEqual(located?.type, "external");
        if (located?.type !== "external") return;
        assert.strictEqual(located.lawRef.attr.lawNum, "平成九年法律第四十八号");
        assert.deepStrictEqual(located.fqPrefixFragments.map(f => f.attr.name), ["第二十三条", "第三項", "第三号"]);
        assert.strictEqual(samePointerEnv.pointer.fragments()[0].attr.targetPath, "Article=23/Paragraph=3/Item=3");
    });

    it("locates \"同項\" after a LawRef whose law title consists of Ruby (沖縄の復帰に伴う文部省関係省令の適用の特別措置等に関する省令)", async () => {
        const xml = makeLawXML(
            "MinisterialOrdinance",
            "昭和四十七年文部省令第二十八号",
            "沖縄の復帰に伴う文部省関係省令の適用の特別措置等に関する省令",
            ["<Ruby>へ<Rt>ヽ</Rt></Ruby><Ruby>き<Rt>ヽ</Rt></Ruby>地教育振興法施行規則（昭和三十四年文部省令第二十一号）第十二条第一項の規定の適用については、法の施行後同項に規定するへき地等学校となるものに勤務した期間は、同項に規定するへき地等学校に勤務した期間とみなす。"],
        );

        const result = await analyzeXML(xml);

        assertTextRangesConsistent(result);

        const samePointerEnvs = findPointerEnvs(result, "同項", "法の施行後同項");
        assert.lengthOf(samePointerEnvs, 2);
        for (const samePointerEnv of samePointerEnvs) {
            const located = samePointerEnv.located;
            assert.strictEqual(located?.type, "external");
            if (located?.type !== "external") return;
            assert.strictEqual(located.lawRef.attr.lawNum, "昭和三十四年文部省令第二十一号");
            assert.strictEqual(samePointerEnv.pointer.fragments()[0].attr.targetPath, "Article=12/Paragraph=1");
        }
    });

    it("does not refer to itself even if a stale text range makes it look preceding", async () => {
        const result = await analyze({
            elToBeModified: parse(`\
第一条　この法律は、公布の日から施行する。
２　前項の規定にかかわらず、第一条の規定は適用しない。
３　第一項の規定による届出をした者は、同項に規定する事項を変更したときは、届け出なければならない。
`).value,
        });

        const [samePointerEnv] = findPointerEnvs(result, "同項", "同項に規定する事項");
        assert.exists(samePointerEnv);
        const { sentenceEnv } = samePointerEnv;
        const currentTextRange = sentenceEnv.textRageOfEL(samePointerEnv.pointer);
        assert.exists(currentTextRange);
        if (!currentTextRange) return;

        sentenceEnv.addPointerLike({
            textRange: [currentTextRange[0] - 2, currentTextRange[0]],
            pointerLike: samePointerEnv,
        });

        assert.doesNotThrow(() => samePointerEnv.locate({
            force: true,
            declarations: result.declarations.db,
            lawRefByDeclarationID: new Map(),
        }));
        assert.strictEqual(samePointerEnv.located?.type, "internal");
        assert.strictEqual(samePointerEnv.pointer.fragments()[0].attr.targetPath, "Article=1/Paragraph=1");
    });

    it("does not recurse infinitely on a cyclic reference between SAME pointers", async () => {
        const result = await analyze({
            elToBeModified: parse(`\
第一条　この法律は、公布の日から施行する。
２　同項の規定による届出をした者は、同項に規定する事項を変更したときは、届け出なければならない。
`).value,
        });

        const [firstEnv, secondEnv] = findPointerEnvs(result, "同項", "同項に規定する事項");
        assert.exists(firstEnv);
        assert.exists(secondEnv);
        const { sentenceEnv } = firstEnv;
        const firstTextRange = sentenceEnv.textRageOfEL(firstEnv.pointer);
        assert.exists(firstTextRange);
        if (!firstTextRange) return;

        // Make the first "同項" refer to the second one to form a cycle.
        sentenceEnv.addPointerLike({
            textRange: [firstTextRange[0] - 1, firstTextRange[0]],
            pointerLike: secondEnv,
        });

        const locateOptions = {
            force: true,
            declarations: result.declarations.db,
            lawRefByDeclarationID: new Map(),
        };
        assert.doesNotThrow(() => firstEnv.locate(locateOptions));
        assert.doesNotThrow(() => secondEnv.locate(locateOptions));
    });
});
