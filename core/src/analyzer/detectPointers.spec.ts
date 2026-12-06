import { assert } from "chai";
import type * as std from "../law/std/index.ts";
import type { EL } from "../node/el/index.ts";
import xmlToEL from "../node/el/xmlToEL.ts";
import { analyze } from "./index.ts";
import detectPointers from "./detectPointers.ts";

const makeLawXML = (sentences: string[]) => `\
<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<Law Era="Showa" Lang="ja" LawType="MinisterialOrdinance" Num="23" Year="23">
  <LawNum>昭和二十三年厚生省令第二十三号</LawNum>
  <LawBody>
    <LawTitle>食品衛生法施行規則</LawTitle>
    <MainProvision>
${sentences.map((sentence, i) => `\
      <Article Num="${i + 1}">
        <ArticleTitle>第${["一", "二", "三", "四", "五", "六"][i]}条</ArticleTitle>
        <Paragraph Num="1">
          <ParagraphNum/>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">${sentence}</Sentence>
          </ParagraphSentence>
        </Paragraph>
      </Article>
`).join("")}\
    </MainProvision>
  </LawBody>
</Law>
`;

const findAll = (el: EL | string, pred: (el: EL) => boolean): EL[] => {
    if (typeof el === "string") return [];
    return [...(pred(el) ? [el] : []), ...el.children.flatMap(c => findAll(c, pred))];
};

describe("Test detectPointers with character references in sentences", () => {

    it("analyzes sentences containing apostrophes and other escaped characters", async () => {
        const sentences = [
            "β―アポ―８'―カロテナール",
            "２，２'―アゾビスイソブチロニトリル",
            "第一条の規定によるＰ'の値及びＰｃ&apos;の値",
            "Ａ&amp;Ｂ、&quot;Ｃ&quot;、Ｄ&lt;Ｅ&gt;Ｆ",
        ];
        const expectedTexts = [
            "β―アポ―８'―カロテナール",
            "２，２'―アゾビスイソブチロニトリル",
            "第一条の規定によるＰ'の値及びＰｃ'の値",
            "Ａ&Ｂ、\"Ｃ\"、Ｄ<Ｅ>Ｆ",
        ];
        const law = xmlToEL(makeLawXML(sentences)) as std.Law;

        const result = await analyze({ elToBeModified: law });

        const sentenceELs = findAll(law, el => el.tag === "Sentence");
        assert.deepStrictEqual(sentenceELs.map(el => el.text()), expectedTexts);
        assert.deepStrictEqual(result.errors.filter(e => e.message.startsWith("detectPointersInner")), []);

        const pointerRangesList = findAll(sentenceELs[2], el => el.tag === "____PointerRanges");
        assert.deepStrictEqual(pointerRangesList.map(el => el.text()), ["第一条"]);
    });

    it("does not throw on an unparsable sentence and reports an error instead", () => {
        const law = xmlToEL(makeLawXML(["第一条の規定による。"])) as std.Law;
        const sentence = findAll(law, el => el.tag === "Sentence")[0];
        sentence.children.splice(0, sentence.children.length, "第一条の\r\n規定による。");

        const result = detectPointers(law);

        assert.isTrue(result.errors.some(e => e.message.startsWith("detectPointersInner")));
        assert.strictEqual(sentence.text(), "第一条の\r\n規定による。");
    });
});

describe("Test detectPointers with the names of appended items", () => {

    it("uses the inner text of a title in parentheses as the name (鉄道抵当法施行規則 第六条)", async () => {
        const xml = `\
<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<Law Era="Meiji" Lang="ja" LawType="MinisterialOrdinance" Num="37" Year="38">
  <LawNum>明治三十八年逓信省令第三十七号</LawNum>
  <LawBody>
    <LawTitle>鉄道抵当法施行規則</LawTitle>
    <MainProvision>
      <Article Num="6">
        <ArticleTitle>第六条</ArticleTitle>
        <Paragraph Num="1">
          <ParagraphNum/>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">鉄道抵当原簿ハ別記第一号様式ニ依ル表紙及別記第二号様式ニ依ル原簿目録ヲ附シ鉄道財団ノ用紙ヲ編綴シテ之ヲ調整スベシ</Sentence>
          </ParagraphSentence>
        </Paragraph>
      </Article>
    </MainProvision>
    <AppdxNote>
      <AppdxNoteTitle>（別記）</AppdxNoteTitle>
    </AppdxNote>
  </LawBody>
</Law>
`;
        const el = xmlToEL(xml) as std.StdEL;
        const appdxPointers = detectPointers(el).value;
        assert.deepStrictEqual(appdxPointers.map(p => p.pointerText), ["別記"]);

        const analyzedEL = xmlToEL(xml) as std.StdEL;
        await analyze({ elToBeModified: analyzedEL });
        const names = findAll(analyzedEL, e => e.tag === "____PF").map(e => e.attr.name);
        assert.notInclude(names, "別");
        assert.include(names, "別記");
    });
});

describe("Test detectPointers with Latin-letter words containing roman digits", () => {
    const sentences = [
        "ＳＩＭカード（電磁的記録媒体をいう。以下同じ。）の提供に係るもの（事業者が現にＳＩＭカードの提供を行っている場合に限る。）",
        "ＩＣカード、クレジットカード、二次元コードその他の方法を用いて運賃又は料金を円滑に支払うことができるものであること。",
        "乗組員及び乗船している者が避難するための堅固な構造を有する区画であって、ＶＨＦ無線電話、インマルサット無線電話等の外部との通信手段が確保されているものを設けていること。",
        "食品循環資源の量の合計量をいう。第四号Ｉにおいて同じ。",
    ];

    const analyzeSentences = async () => {
        const law = xmlToEL(makeLawXML(sentences)) as std.Law;
        const result = await analyze({ elToBeModified: law });
        const sentenceELs = findAll(law, el => el.tag === "Sentence");
        return { result, sentenceELs };
    };

    it("does not detect a roman digit inside a Latin-letter word as a pointer", async () => {
        const { result, sentenceELs } = await analyzeSentences();
        assert.deepStrictEqual(result.errors.filter(e => e.message.startsWith("detectPointersInner")), []);
        assert.deepStrictEqual(
            sentenceELs.slice(0, 3).map(s => findAll(s, el => el.tag === "____PF").map(el => el.text())),
            [[], [], []],
        );
    });

    it("declares the whole word \"ＳＩＭカード\" and refers to it later", async () => {
        const { sentenceELs } = await analyzeSentences();
        assert.deepStrictEqual(
            findAll(sentenceELs[0], el => el.tag === "____Declaration").map(el => el.attr.name),
            ["ＳＩＭカード"],
        );
        assert.deepStrictEqual(
            findAll(sentenceELs[0], el => el.tag === "____VarRef").map(el => el.text()),
            ["ＳＩＭカード"],
        );
    });

    it("still detects a run of roman digits only as a subitem", async () => {
        const { sentenceELs } = await analyzeSentences();
        assert.deepStrictEqual(
            findAll(sentenceELs[3], el => el.tag === "____PF").map(el => [el.attr.targetType, el.text()]),
            [["Item", "第四号"], ["SUBITEM", "Ｉ"]],
        );
    });
});

describe("Test detectPointers with roman digits standing alone", () => {

    const sentences = [
        "（１）　１５０Ｖ以下のもの",
        "エンドレス状の伝動用のベルト（横断面が台形のもの（Ｖベルト）のうちＶ―リブ型で、円の外周が六〇センチメートルを超え一八〇センチメートル以下のものに限る。）",
        "この式において、Ｃ、Ｉ及びＦの意義は、次のとおりとする。",
        "次の（ｉ）及び（ｉｉ）に掲げる額を合算した額（その額がイに定める額を超えるときは、イに定める額とする。）",
    ];

    it("detects roman digits only in parentheses", async () => {
        const law = xmlToEL(makeLawXML(sentences)) as std.Law;
        const result = await analyze({ elToBeModified: law });
        assert.deepStrictEqual(result.errors.filter(e => e.message.startsWith("detectPointersInner")), []);
        const sentenceELs = findAll(law, el => el.tag === "Sentence");
        assert.deepStrictEqual(
            sentenceELs.map(s => findAll(s, el => el.tag === "____PF").map(el => el.text())),
            [[], [], [], ["ｉ", "ｉｉ", "イ", "イ"]],
        );
    });
});
