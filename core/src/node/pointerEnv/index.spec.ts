import { assert } from "chai";
import type * as std from "../../law/std/index.ts";
import { analyze } from "../../analyzer/index.ts";
import type { Analysis } from "../../analyzer/index.ts";
import xmlToEL from "../el/xmlToEL.ts";
import { parse } from "../../parser/lawtext.ts";
import { PointerEnv, externalPathTagOf } from "./index.ts";
import type { EL } from "../el/index.ts";
import type { PointerTargetType } from "../el/controls/index.ts";
import { ____PF, RelPos } from "../el/controls/index.ts";
import parsePath from "../../path/v1/parse.ts";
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

const assertTargetPathsParsable = (el: EL | string) => {
    if (typeof el === "string") return;
    if (el instanceof ____PF) {
        const paths = (
            (el.attr.targetPath !== undefined)
                ? [el.attr.targetPath]
                : (el.attr.targetPaths !== undefined)
                    ? JSON.parse(el.attr.targetPaths) as string[]
                    : []
        );
        for (const path of paths) {
            if (path === "") continue;
            assert.isTrue(parsePath(path).ok, `targetPath "${path}" of "${el.text()}" is not parsable`);
        }
    }
    for (const child of el.children) assertTargetPathsParsable(child);
};

const findPFs = (el: EL | string, name: string): ____PF[] => {
    if (typeof el === "string") return [];
    if (el instanceof ____PF) return el.attr.name === name ? [el] : [];
    return el.children.flatMap(c => findPFs(c, name));
};

describe("Test targetPath of external references", () => {

    it("uses Subitem1 for a subitem after an item (二種接続料規則 第一条)", async () => {
        const xml = makeLawXML(
            "MinisterialOrdinance",
            "平成二十八年総務省令第三十一号",
            "第二種指定電気通信設備接続料規則",
            ["この省令は、第二種指定電気通信設備との接続に関し当該第二種指定電気通信設備を設置する電気通信事業者（以下「事業者」という。）が取得すべき金額（以下「接続料」という。）に関して、電気通信事業法（以下「法」という。）第三十四条第三項第一号ロの総務省令で定める機能（以下「法定機能」という。）、法定機能ごとの適正な原価及び適正な利潤の算定方法並びに精算に関する事項を定め、もって法定機能ごとの接続料が、適正かつ明確に定められ、能率的な経営の下における適正な原価に適正な利潤を加えたものであることを確保することを目的とする。"],
        );
        const el = xmlToEL(xml) as std.StdEL;
        await analyze({ elToBeModified: el });
        assertTargetPathsParsable(el);

        const [fragment] = findPFs(el, "ロ");
        assert.exists(fragment);
        assert.strictEqual(fragment.attr.targetScope, "external");
        assert.strictEqual(fragment.attr.targetLawNum, "昭和五十九年法律第八十六号");
        assert.strictEqual(fragment.attr.targetPath, "Article=34/Paragraph=3/Item=1/Subitem1=2");
    });

    it("gives no targetPath to a sentence part such as \"前段\" (二種接続料規則 第六条第二項)", async () => {
        const xml = makeLawXML(
            "MinisterialOrdinance",
            "平成二十八年総務省令第三十一号",
            "第二種指定電気通信設備接続料規則",
            ["この場合において、算定の基礎として用いる資産、負債及び純資産の額は、貸借対照表（接続会計規則第四条の規定により読み替えて準用する電気通信事業会計規則第五条第一項前段の規定に基づき作成する貸借対照表をいう。以下同じ。）に計上された期首及び期末の額の合計を二で除したものを用いるものとする。"],
        );
        const el = xmlToEL(xml) as std.StdEL;
        await analyze({ elToBeModified: el });
        assertTargetPathsParsable(el);

        const [paragraphFragment] = findPFs(el, "第一項");
        assert.exists(paragraphFragment);
        assert.strictEqual(paragraphFragment.attr.targetScope, "external");
        assert.strictEqual(paragraphFragment.attr.targetPath, "Article=5/Paragraph=1");

        const [partFragment] = findPFs(el, "前段");
        assert.exists(partFragment);
        assert.strictEqual(partFragment.attr.targetScope, "external");
        assert.isUndefined(partFragment.attr.targetPath);
        assert.deepStrictEqual(JSON.parse(partFragment.attr.targetTextFragments ?? "null"), ["第五条", "第一項", "前段"]);
    });

    it("uses the tag guessed from the name for an appended item (大都市法施行規則 第十二条第一項)", async () => {
        const xml = `\
<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<Law Era="Showa" Lang="ja" LawType="MinisterialOrdinance" Num="20" Year="50">
  <LawNum>昭和五十年建設省令第二十号</LawNum>
  <LawBody>
    <LawTitle>大都市地域における住宅及び住宅地の供給の促進に関する特別措置法施行規則</LawTitle>
    <MainProvision>
      <Article Num="12">
        <ArticleTitle>第十二条</ArticleTitle>
        <Paragraph Num="1">
          <ParagraphNum/>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">特定土地区画整理事業にあつては、土地区画整理法施行規則別記様式第六（一）の「記事」欄には、同様式備考６によるもののほか、従前の土地又は換地処分後の土地につき、次に掲げる場合に、それぞれその旨を記載するものとする。</Sentence>
          </ParagraphSentence>
        </Paragraph>
      </Article>
    </MainProvision>
    <AppdxStyle>
      <AppdxStyleTitle WritingMode="vertical">別記様式第六</AppdxStyleTitle>
    </AppdxStyle>
  </LawBody>
</Law>
`;
        const el = xmlToEL(xml) as std.StdEL;
        await analyze({ elToBeModified: el });
        assertTargetPathsParsable(el);

        const [fragment] = findPFs(el, "別記様式第六");
        assert.exists(fragment);
        assert.strictEqual(fragment.attr.targetScope, "external");
        assert.strictEqual(fragment.attr.targetLawNum, "昭和三十年建設省令第五号");
        assert.strictEqual(fragment.attr.num, "6");
        assert.strictEqual(fragment.attr.targetPath, "AppdxStyle=6");
    });
});

describe("Test externalPathTagOf", () => {
    const makePF = (targetType: PointerTargetType, name: string) => new ____PF({ relPos: RelPos.NAMED, targetType, name, range: null });

    it("decides the level of a subitem from the preceding path (e.g. \"第一号ロ(１)\")", () => {
        assert.strictEqual(externalPathTagOf(makePF("SUBITEM", "ロ"), "Article=1/Paragraph=1/Item=1"), "Subitem1");
        assert.strictEqual(externalPathTagOf(makePF("SUBITEM", "(１)"), "Article=1/Paragraph=1/Item=1/Subitem1=2"), "Subitem2");
        assert.strictEqual(externalPathTagOf(makePF("SUBITEM", "ｉ"), "Article=1/Item=1/Subitem1=2/Subitem2=1/Subitem3=1/Subitem4=1/Subitem5=1/Subitem6=1/Subitem7=1/Subitem8=1/Subitem9=1"), "Subitem10");
    });

    it("gives no tag to a subitem that does not follow an item", () => {
        assert.isNull(externalPathTagOf(makePF("SUBITEM", "ノ"), "Article=5"));
        assert.isNull(externalPathTagOf(makePF("SUBITEM", "ロ"), ""));
        assert.isNull(externalPathTagOf(makePF("SUBITEM", "ｉ"), "Article=1/Item=1/Subitem1=2/Subitem2=1/Subitem3=1/Subitem4=1/Subitem5=1/Subitem6=1/Subitem7=1/Subitem8=1/Subitem9=1/Subitem10=1"));
    });

    it("guesses the tag of an appended item from its name only at the top", () => {
        assert.strictEqual(externalPathTagOf(makePF("APPDX", "別表第二"), ""), "AppdxTable");
        assert.strictEqual(externalPathTagOf(makePF("APPDX", "別記様式第六"), ""), "AppdxStyle");
        assert.strictEqual(externalPathTagOf(makePF("APPDX", "附則別表第一"), ""), "SupplProvision/SupplProvisionAppdxTable");
        assert.isNull(externalPathTagOf(makePF("APPDX", "付録第一"), ""));
        assert.isNull(externalPathTagOf(makePF("APPDX", "別表第二"), "Article=1"));
    });

    it("gives no tag to the target types without a path fragment", () => {
        for (const targetType of ["FIRSTPART", "LATTERPART", "MAINPART", "PROVISO", "TableStruct"] as const) {
            assert.isNull(externalPathTagOf(makePF(targetType, "前段"), "Article=1/Paragraph=1"), targetType);
        }

        assert.isNull(externalPathTagOf(makePF(undefined as unknown as PointerTargetType, "第二表"), "AppdxStyle=2"));
    });

    it("uses the target types that are tags as they are", () => {
        assert.strictEqual(externalPathTagOf(makePF("Chapter", "第二章"), ""), "Chapter");
        assert.strictEqual(externalPathTagOf(makePF("Article", "第三条"), ""), "Article");
        assert.strictEqual(externalPathTagOf(makePF("SupplProvision", "附則"), ""), "SupplProvision");
    });
});
