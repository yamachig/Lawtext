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

    it("uses Subitem2 for a parenthesized number after a subitem (社会福祉法施行規則 第三十九条第四項)", async () => {
        const xml = makeLawXML(
            "MinisterialOrdinance",
            "昭和二十六年厚生省令第二十八号",
            "社会福祉法施行規則",
            [
                "社会福祉法（昭和二十六年法律第四十五号。以下「法」という。）第十九条第一項第五号に規定する厚生労働省令で定める者は、次のとおりとする。",
                "法第百二十七条第五号ロ（３）に規定する当該一般社団法人の各役員と厚生労働省令で定める特殊の関係がある者は、次に掲げる者とする。",
            ],
        );
        const el = xmlToEL(xml) as std.StdEL;
        await analyze({ elToBeModified: el });
        assertTargetPathsParsable(el);

        const [subitem1Fragment] = findPFs(el, "ロ");
        assert.exists(subitem1Fragment);
        assert.strictEqual(subitem1Fragment.attr.targetPath, "Article=127/Item=5/Subitem1=2");

        const [subitem2Fragment] = findPFs(el, "（３）");
        assert.exists(subitem2Fragment);
        assert.strictEqual(subitem2Fragment.attr.targetScope, "external");
        assert.strictEqual(subitem2Fragment.attr.targetLawNum, "昭和二十六年法律第四十五号");
        assert.strictEqual(subitem2Fragment.attr.targetPath, "Article=127/Item=5/Subitem1=2/Subitem2=3");
    });
    it("uses Subitem3 for a parenthesized iroha after a parenthesized number (廃棄物の処理及び清掃に関する法律施行規則 第一条の五)", async () => {
        const xml = makeLawXML(
            "MinisterialOrdinance",
            "昭和四十六年厚生省令第三十五号",
            "廃棄物の処理及び清掃に関する法律施行規則",
            [
                "廃棄物の処理及び清掃に関する法律施行令（昭和四十六年政令第三百号。以下「令」という。）第一条第一号の二の環境省令で定める廃水銀は、水銀又はその化合物が使用されている製品（以下「水銀使用製品」という。）が一般廃棄物となつたものから回収したものとする。",
                "令第三条第一号リ（１）（ロ）の規定による掲示板は、縦及び横それぞれ六十センチメートル以上であり、かつ、次に掲げる事項を表示したものでなければならない。",
            ],
        );
        const el = xmlToEL(xml) as std.StdEL;
        await analyze({ elToBeModified: el });
        assertTargetPathsParsable(el);

        const [subitem3Fragment] = findPFs(el, "（ロ）");
        assert.exists(subitem3Fragment);
        assert.strictEqual(subitem3Fragment.attr.targetScope, "external");
        assert.strictEqual(subitem3Fragment.attr.targetLawNum, "昭和四十六年政令第三百号");
        assert.strictEqual(subitem3Fragment.attr.targetPath, "Article=3/Item=1/Subitem1=9/Subitem2=1/Subitem3=2");
    });
    it("puts a parenthesized number after a conjunction at the level of the preceding one (都市再開発法施行令 第一条の四第二項)", async () => {
        const xml = makeLawXML(
            "CabinetOrder",
            "昭和四十四年政令第二百三十二号",
            "都市再開発法施行令",
            [
                "都市再開発法（以下「法」という。）第二条第四号の政令で定める公共の用に供する施設は、緑地、下水道、河川、運河、水路並びに学校教育法（昭和二十二年法律第二十六号）第二条第二項に規定する公立学校のうち小学校、中学校及び義務教育学校とする。",
                "法第三条の二第二号イ（１）及び（２）の政令で定める割合は、十分の七とする。",
            ],
        );
        const el = xmlToEL(xml) as std.StdEL;
        await analyze({ elToBeModified: el });
        assertTargetPathsParsable(el);

        const [firstFragment] = findPFs(el, "（１）");
        assert.exists(firstFragment);
        assert.strictEqual(firstFragment.attr.targetPath, "Article=3_2/Item=2/Subitem1=1/Subitem2=1");

        const [secondFragment] = findPFs(el, "（２）");
        assert.exists(secondFragment);
        assert.strictEqual(secondFragment.attr.targetScope, "external");
        assert.strictEqual(secondFragment.attr.targetLawNum, "昭和四十四年法律第三十八号");
        assert.strictEqual(secondFragment.attr.targetPath, "Article=3_2/Item=2/Subitem1=1/Subitem2=2");
    });
});

describe("Test PointerEnv.locate for subitems", () => {

    // "ロ" (Subitem1, Num 2) must not be confused with "（２）" (Subitem2, Num 2) under "イ",
    // and "（５）" is searched under "ロ" (the Subitem2 level next to "ロ").
    it("locates a subitem at the level next to its parent (国家戦略特別区域法施行規則 第三条第二号)", async () => {
        const xml = `\
<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<Law Era="Heisei" Lang="ja" LawType="MinisterialOrdinance" Num="20" Year="26">
  <LawNum>平成二十六年内閣府令第二十号</LawNum>
  <LawBody>
    <LawTitle>国家戦略特別区域法施行規則</LawTitle>
    <MainProvision>
      <Article Num="1">
        <ArticleTitle>第一条</ArticleTitle>
        <Paragraph Num="1">
          <ParagraphNum/>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">国家戦略特別区域法（以下「法」という。）第二条第二項第二号の内閣府令で定める事業は、次に掲げるものとする。</Sentence>
          </ParagraphSentence>
          <Item Num="1">
            <ItemTitle>一</ItemTitle>
            <ItemSentence>
              <Sentence Num="1" WritingMode="vertical">産業の国際競争力の強化又は国際的な経済活動の拠点の形成に資するものとして我が国の経済社会の活力の向上及び持続的発展に寄与することが見込まれる事業であって次に掲げるもの（次号に掲げるものを除く。）</Sentence>
            </ItemSentence>
          <Subitem1 Num="1">
            <Subitem1Title>イ</Subitem1Title>
            <Subitem1Sentence><Sentence Num="1" WritingMode="vertical">高度な医療の提供に資する医療技術、医療機器若しくは医薬品の研究開発又はその成果を活用した製品の開発若しくは生産若しくは役務の開発若しくは提供に関する事業であって次に掲げるもの</Sentence></Subitem1Sentence>
            <Subitem2 Num="1">
              <Subitem2Title>（１）</Subitem2Title>
              <Subitem2Sentence><Sentence Num="1" WritingMode="vertical">放射線療法その他高度な医療の提供に資する医薬品又は医療機器の研究開発又は製造に関する事業（これらの事業に必要な施設又は設備の整備又は運営に関する事業を含む。）</Sentence></Subitem2Sentence>
            </Subitem2>
            <Subitem2 Num="2">
              <Subitem2Title>（２）</Subitem2Title>
              <Subitem2Sentence><Sentence Num="1" WritingMode="vertical">高度な細胞の再生及び移植による再生医療（以下この（２）及び第十一条の二第二号イ（１）において「高度再生医療」という。）の研究開発又は高度再生医療を行うために必要な物質の培養、製造若しくは研究開発に関する事業（これらの事業に必要な施設又は設備の整備又は運営に関する事業を含む。）</Sentence></Subitem2Sentence>
            </Subitem2>
          </Subitem1>
          <Subitem1 Num="2">
            <Subitem1Title>ロ</Subitem1Title>
            <Subitem1Sentence><Sentence Num="1" WritingMode="vertical">我が国の経済社会の活力の向上及び持続的発展に寄与することが見込まれる産業に係る国際的な事業機会の創出その他当該産業に係る国際的な規模の事業活動の促進に資する事業であって次に掲げるもの</Sentence></Subitem1Sentence>
            <Subitem2 Num="1">
              <Subitem2Title>（１）</Subitem2Title>
              <Subitem2Sentence><Sentence Num="1" WritingMode="vertical">二以上の法人（これらの法人の本店又は主たる事務所が所在する国又は海外の地域の数が二以上であるものに限る。）のそれぞれの総株主等の議決権（総株主又は総出資者の議決権をいう。）の過半数を取得し、又は保有することにより、当該二以上の法人が行う事業の方針を策定するとともに、内部統制の整備支援、資金運用等の業績管理その他の当該二以上の法人が行う事業を統括する事業（当該事業に係る第三条第一項に規定する事業実施計画が内閣総理大臣が定める要件を満たすものに限る。）</Sentence></Subitem2Sentence>
            </Subitem2>
            <Subitem2 Num="2">
              <Subitem2Title>（２）</Subitem2Title>
              <Subitem2Sentence><Sentence Num="1" WritingMode="vertical">国際会議等に参加する者の利用に供する大規模な集会施設、宿泊施設、文化施設その他の利用に供する施設又は設備の整備、運営又はサービスの提供に関する事業（国際会議等に参加する者に係るものに限る。）</Sentence></Subitem2Sentence>
            </Subitem2>
            <Subitem2 Num="3">
              <Subitem2Title>（３）</Subitem2Title>
              <Subitem2Sentence><Sentence Num="1" WritingMode="vertical">国際会議等への外国人の参加に必要な渡航に係る手続の代行又は当該渡航に付随して行う通訳案内その他の外国人の参加者の便宜となるサービスの提供に関する事業</Sentence></Subitem2Sentence>
            </Subitem2>
            <Subitem2 Num="4">
              <Subitem2Title>（４）</Subitem2Title>
              <Subitem2Sentence><Sentence Num="1" WritingMode="vertical">外国会社（会社法（平成十七年法律第八十六号）第二条第二号に規定する外国会社をいう。（７）及び（８）において同じ。）、国際機関その他の者に勤務する者の子女又は海外から招へいした研究者の子女を対象とした外国語による教育に関する事業</Sentence></Subitem2Sentence>
            </Subitem2>
            <Subitem2 Num="5">
              <Subitem2Title>（５）</Subitem2Title>
              <Subitem2Sentence><Sentence Num="1" WritingMode="vertical">主に英語により授業を行い、かつ、外国籍を有する生徒が過半である学校教育法（昭和二十二年法律第二十六号）第一条に規定する学校又は同法第百三十四条に規定する各種学校（第三条第一項第二号から第四号までにおいて「外国人学校」という。）の用に供される施設（その用に供されなくなった場合には建築基準法令の規定（建築基準法（昭和二十五年法律第二百一号）並びにこれに基づく命令及び条例の規定をいう。第三条第一項第二号において同じ。）に適合しないこととなるものに限る。）の整備に関する事業</Sentence></Subitem2Sentence>
            </Subitem2>
          </Subitem1>
          </Item>
        </Paragraph>
      </Article>
      <Article Num="3">
        <ArticleTitle>第三条</ArticleTitle>
        <Paragraph Num="1">
          <ParagraphNum/>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">第一条各号に規定する事業を実施しようとする者は、当該事業を行うことについての計画その他の事項について記載した別記様式第一による事業実施計画に、当該者の次に掲げる書類を添えて、これらを国家戦略特別区域担当大臣（法第七条第一項第一号に規定する国家戦略特別区域担当大臣をいう。以下同じ。）に提出するものとする。</Sentence>
          </ParagraphSentence>
          <Item Num="2">
            <ItemTitle>二</ItemTitle>
            <ItemSentence>
              <Sentence Num="1" WritingMode="vertical">第一条第一号ロ（５）に掲げる事業を実施しようとする者にあっては、当該事業を行う土地の区域について決定された都市計画に関する図書（当該事業に係る外国人学校の用に供される施設が、その用に供されなくなった場合には建築基準法令の規定に適合しないこととなることが明らかであることが確認できるものに限る。）の写し</Sentence>
            </ItemSentence>
          </Item>
        </Paragraph>
      </Article>
    </MainProvision>
  </LawBody>
</Law>
`;
        const el = xmlToEL(xml) as std.StdEL;
        await analyze({ elToBeModified: el });
        assertTargetPathsParsable(el);

        const [subitem1Fragment] = findPFs(el, "ロ");
        assert.exists(subitem1Fragment);
        assert.strictEqual(subitem1Fragment.attr.targetScope, "internal");
        assert.strictEqual(subitem1Fragment.attr.targetPath, "Article=1/Item=1/Subitem1=2");

        const [subitem2Fragment] = findPFs(el, "（５）");
        assert.exists(subitem2Fragment);
        assert.strictEqual(subitem2Fragment.attr.targetScope, "internal");
        assert.strictEqual(subitem2Fragment.attr.targetPath, "Article=1/Item=1/Subitem1=2/Subitem2=5");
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
