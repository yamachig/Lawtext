import { assert } from "chai";
import { parse } from "../../parser/lawtext.ts";
import { assertELVaridity } from "../../parser/std/testHelper.ts";
import { analyze } from "../index.ts";
import type { Analysis } from "../index.ts";
import type { EL } from "../../node/el/index.ts";
import { ____LawRef, ____PF } from "../../node/el/controls/index.ts";

const analyzeLawtext = async (lawtext: string) => {
    const law = parse(lawtext).value;
    const analysis = await analyze({ elToBeModified: law });
    assertELVaridity(law, lawtext, true);
    return { law, analysis };
};

const findELs = (el: EL | string, isTarget: (el: EL) => boolean): EL[] => {
    if (typeof el === "string") return [];
    const found: EL[] = [];
    if (isTarget(el)) found.push(el);
    for (const child of el.children) found.push(...findELs(child as EL | string, isTarget));
    return found;
};

const isPF = (el: EL) => el instanceof ____PF;
const isLawRef = (el: EL) => el instanceof ____LawRef;

const declarationsOf = (analysis: Analysis, name: string) => (
    analysis.declarations.values()
        .filter(d => d.attr.name === name)
        .map(d => ({ type: d.attr.type, value: d.value }))
);

const pfsOf = (analysis: Analysis) => (
    analysis.pointerRangesList
        .flatMap(pointerRanges => (findELs(pointerRanges, isPF) as ____PF[]))
        .map(pf => ({
            name: pf.attr.name,
            targetScope: pf.attr.targetScope,
            targetLawNum: pf.attr.targetLawNum,
        }))
);

const lawTitleMessagesOf = (analysis: Analysis) => (
    analysis.errors
        .map(e => e.message)
        .filter(m => m.startsWith("processLawTitleAlias:") || m.startsWith("processLawTitleBeforePointerRanges:"))
);

const lawRefsOf = (analysis: Analysis) => (
    analysis.sentenceEnvs
        .flatMap(sentenceEnv => (findELs(sentenceEnv.el, isLawRef) as ____LawRef[]))
        .map(lawRef => ({ text: lawRef.text(), ...lawRef.attr }))
);

describe("Test processLawTitleAlias", () => {

    it("Success case: law title without LawNum and a following alias (resolved by the law list)", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
金融商品取引法施行令
（昭和四十年政令第三百二十一号）

  （定義）
第一条　金融商品取引法（以下「法」という。）第二条第一項第二十一号に規定する政令で定める者は、次に掲げる者とする。

第二条　法第三条に規定する政令で定めるものは、次に掲げるものとする。
`;
        const { analysis } = await analyzeLawtext(lawtext);

        assert.deepStrictEqual(declarationsOf(analysis, "法"), [
            {
                type: "LawTitle",
                value: {
                    isCandidate: false,
                    text: "昭和二十三年法律第二十五号",
                    sentenceTextRange: {
                        start: { sentenceIndex: 0, textOffset: 0 },
                        end: { sentenceIndex: 0, textOffset: 7 },
                    },
                },
            },
        ]);

        assert.deepStrictEqual(lawRefsOf(analysis), [
            {
                text: "金融商品取引法（以下「法」という。）",
                includingDeclarationID: "decl-sentence_0-text_11_12",
                suggestedLawTitle: "金融商品取引法",
                lawNum: "昭和二十三年法律第二十五号",
            },
        ]);

        assert.deepStrictEqual(pfsOf(analysis), [
            { name: "第二条", targetScope: "external", targetLawNum: "昭和二十三年法律第二十五号" },
            { name: "第一項", targetScope: "external", targetLawNum: "昭和二十三年法律第二十五号" },
            { name: "第二十一号", targetScope: "external", targetLawNum: "昭和二十三年法律第二十五号" },
            { name: "第三条", targetScope: "external", targetLawNum: "昭和二十三年法律第二十五号" },
        ]);

        // The link by a law title without LawNum is recorded, since it is a guess from the law title.
        assert.deepStrictEqual(lawTitleMessagesOf(analysis), ["processLawTitleAlias: 法令番号のない法令名「金融商品取引法」を、法令の一覧の題名から、法令番号「昭和二十三年法律第二十五号」の法令に結び付けました。"]);
    });

    it("Success case: law title without LawNum and an alias with a scope", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
第一条　行政手続における特定の個人を識別するための番号の利用等に関する法律（以下この条及び次条第一項において「番号利用法」という。）第二条第五項に規定する個人番号を記載するものとする。

第二条　番号利用法第十九条第八号の規定により提供を受けるものとする。
`;
        const { analysis } = await analyzeLawtext(lawtext);

        assert.deepStrictEqual(
            declarationsOf(analysis, "番号利用法").map(d => [d.type, d.value?.isCandidate === false && d.value.text]),
            [["LawTitle", "平成二十五年法律第二十七号"]],
        );

        assert.deepStrictEqual(
            pfsOf(analysis).filter(pf => ["第二条", "第五項", "第十九条", "第八号"].includes(pf.name ?? "")),
            [
                { name: "第二条", targetScope: "external", targetLawNum: "平成二十五年法律第二十七号" },
                { name: "第五項", targetScope: "external", targetLawNum: "平成二十五年法律第二十七号" },
                { name: "第十九条", targetScope: "external", targetLawNum: "平成二十五年法律第二十七号" },
                { name: "第八号", targetScope: "external", targetLawNum: "平成二十五年法律第二十七号" },
            ],
        );
    });

    it("Success case: law title declared with LawNum in the enact statement", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
電波法施行令
（平成十三年政令第二百四十五号）

:enact-statement:内閣は、電波法（昭和二十五年法律第百三十一号）第二十四条の三第一項の規定に基づき、この政令を制定する。

第一条　電波法（以下「法」という。）第二十四条の三第一項の政令で定める者は、次のとおりとする。

第二条　法第七十一条の二第一項の政令で定める者は、次のとおりとする。
`;
        const { analysis } = await analyzeLawtext(lawtext);

        assert.deepStrictEqual(
            declarationsOf(analysis, "法").map(d => [d.type, d.value?.isCandidate === false && d.value.text]),
            [["LawTitle", "昭和二十五年法律第百三十一号"]],
        );

        // The LawRef with LawNum in the enact statement is generated by processLawRef,
        // and only the LawRef without LawNum in Article 1 is generated by processLawTitleAlias (not duplicated).
        assert.deepStrictEqual(
            lawRefsOf(analysis).map(({ text, lawNum, includingDeclarationID }) => [text, lawNum, includingDeclarationID]),
            [
                ["電波法（昭和二十五年法律第百三十一号）", "昭和二十五年法律第百三十一号", "decl-sentence_0-text_4_7"],
                ["電波法（以下「法」という。）", "昭和二十五年法律第百三十一号", "decl-sentence_1-text_7_8"],
            ],
        );

        assert.deepStrictEqual(
            pfsOf(analysis).filter(pf => pf.name === "第七十一条の二"),
            [{ name: "第七十一条の二", targetScope: "external", targetLawNum: "昭和二十五年法律第百三十一号" }],
        );

        assert.deepStrictEqual(lawTitleMessagesOf(analysis), ["processLawTitleAlias: 法令番号のない法令名「電波法」を、同じ法令の中で法令番号とともに引用された法令名又は法令番号とともに定められた略称から、法令番号「昭和二十五年法律第百三十一号」の法令に結び付けました。"]);
    });

    it("Success case: law title with LawNum is handled by processLawRef, not by processLawTitleAlias", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
第一条　電波法（昭和二十五年法律第百三十一号。以下「法」という。）第四条の規定によるものとする。

第二条　法第五条の規定によるものとする。
`;
        const { analysis } = await analyzeLawtext(lawtext);

        assert.deepStrictEqual(
            lawRefsOf(analysis).map(({ text, lawNum, includingDeclarationID }) => [text, lawNum, includingDeclarationID]),
            [["電波法（昭和二十五年法律第百三十一号。以下「法」という。）", "昭和二十五年法律第百三十一号", "decl-sentence_0-text_22_23"]],
        );
        assert.deepStrictEqual(
            pfsOf(analysis).filter(pf => pf.name === "第五条"),
            [{ name: "第五条", targetScope: "external", targetLawNum: "昭和二十五年法律第百三十一号" }],
        );

        // Not a reference by a law title without LawNum.
        assert.deepStrictEqual(lawTitleMessagesOf(analysis), []);
    });

    it("Success case: definition of a law title in a name list", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
電波法施行規則
（昭和二十五年電波監理委員会規則第十四号）

:enact-statement:電波法（昭和二十五年法律第百三十一号）第四条の規定に基き、この規則を制定する。

  （定義等）
第二条　電波法に基づく命令の規定の解釈に関しては、別に規定するもののほか、次の定義に従うものとする。
  一　「法」とは、電波法をいう。
  二　「手数料令」とは、電波法関係手数料令をいう。
  三　「施行規則」とは、電波法施行規則をいう。
  四　「通信憲章」とは、国際電気通信連合憲章をいう。

第三条　法第百二条の十九第一項の総務省令で定める事項は、手数料令第二条に規定するもののほか、施行規則第一条に規定する事項とする。
`;
        const { analysis } = await analyzeLawtext(lawtext);

        // The head of the name list "電波法に基づく命令の…" is accepted,
        // since the LawNum of "電波法" appears in the enact statement (this law is an order based on 電波法).

        assert.deepStrictEqual(declarationsOf(analysis, "法"), [
            {
                type: "LawTitle",
                value: {
                    isCandidate: false,
                    text: "昭和二十五年法律第百三十一号",
                    sentenceTextRange: {
                        start: { sentenceIndex: 2, textOffset: 6 },
                        end: { sentenceIndex: 2, textOffset: 9 },
                    },
                },
            },
        ]);
        assert.deepStrictEqual(
            declarationsOf(analysis, "手数料令").map(d => [d.type, d.value?.isCandidate === false && d.value.text]),
            [["LawTitle", "昭和三十三年政令第三百七号"]],
        );

        // The own law is not linked as an external law.
        assert.deepStrictEqual(
            declarationsOf(analysis, "施行規則").map(d => [d.type, d.value?.isCandidate === false && d.value.text]),
            [["Keyword", "電波法施行規則"]],
        );

        // Not a law title.
        assert.deepStrictEqual(
            declarationsOf(analysis, "通信憲章").map(d => [d.type, d.value?.isCandidate === false && d.value.text]),
            [["Keyword", "国際電気通信連合憲章"]],
        );

        assert.deepStrictEqual(
            lawRefsOf(analysis).map(({ text, lawNum }) => [text, lawNum]),
            [
                ["電波法（昭和二十五年法律第百三十一号）", "昭和二十五年法律第百三十一号"],
                ["電波法", "昭和二十五年法律第百三十一号"],
                ["電波法関係手数料令", "昭和三十三年政令第三百七号"],
            ],
        );

        assert.deepStrictEqual(
            pfsOf(analysis).filter(pf => ["第百二条の十九", "第二条"].includes(pf.name ?? "")).slice(-2),
            [
                { name: "第百二条の十九", targetScope: "external", targetLawNum: "昭和二十五年法律第百三十一号" },
                { name: "第二条", targetScope: "external", targetLawNum: "昭和三十三年政令第三百七号" },
            ],
        );

        assert.deepStrictEqual(lawTitleMessagesOf(analysis), [
            "processLawTitleAlias: 法令番号のない法令名「電波法関係手数料令」を、法令の一覧の題名から、法令番号「昭和三十三年政令第三百七号」の法令に結び付けました。",
            "processLawTitleAlias: 法令番号のない法令名「電波法」を、同じ法令の中で法令番号とともに引用された法令名又は法令番号とともに定められた略称から、法令番号「昭和二十五年法律第百三十一号」の法令に結び付けました。",
        ]);
    });

    it("Success case: head of a name list for orders based on a law other than the superior law is not accepted", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
電波法施行規則
（昭和二十五年電波監理委員会規則第十四号）

:enact-statement:電波法（昭和二十五年法律第百三十一号）第四条の規定に基き、この規則を制定する。

  （定義等）
第二条　電気通信事業法に基づく命令の規定の解釈に関しては、別に規定するもののほか、次の定義に従うものとする。
  一　「法」とは、電気通信事業法をいう。
`;
        const { analysis } = await analyzeLawtext(lawtext);

        // The LawNum of "電気通信事業法" is neither the LawNum of this law nor in the enact statement,
        // so the head is not taken as a name list for this law.
        assert.deepStrictEqual(declarationsOf(analysis, "法"), []);
    });

    it("Success case: law title not linked if ambiguous", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
第一条　集落地域整備法施行規則（以下「規則」という。）第一条の規定により定めるものとする。
`;
        const { analysis } = await analyzeLawtext(lawtext);

        // "集落地域整備法施行規則" matches multiple laws in the law list
        assert.deepStrictEqual(
            declarationsOf(analysis, "規則").map(d => d.type),
            ["Keyword"],
        );

        assert.deepStrictEqual(lawRefsOf(analysis), []);
        assert.deepStrictEqual(lawTitleMessagesOf(analysis), []);
    });

    it("Success case: text preceding law title is not checked", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
第一条　旧電波法（以下「旧法」という。）第一条の規定により定めるものとする。

第二条　改正前の電波法（以下「改正前法」という。）第二条の規定により定めるものとする。
`;
        const { analysis } = await analyzeLawtext(lawtext);

        // Like processLawRef, the versions ("旧", "改正前の", etc.) are not distinguished,
        // and the names are linked to the current law.
        assert.deepStrictEqual(
            declarationsOf(analysis, "旧法").map(d => [d.type, d.value?.isCandidate === false && d.value.text]),
            [["LawTitle", "昭和二十五年法律第百三十一号"]],
        );
        assert.deepStrictEqual(
            declarationsOf(analysis, "改正前法").map(d => [d.type, d.value?.isCandidate === false && d.value.text]),
            [["LawTitle", "昭和二十五年法律第百三十一号"]],
        );

        assert.deepStrictEqual(
            lawRefsOf(analysis).map(({ text, lawNum }) => [text, lawNum]),
            [
                ["電波法（以下「旧法」という。）", "昭和二十五年法律第百三十一号"],
                ["電波法（以下「改正前法」という。）", "昭和二十五年法律第百三十一号"],
            ],
        );
    });
    it("Success case: old law title with LawNum in the enact statement (processLawRef reports the mismatch)", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
金融商品取引法施行令
（昭和四十年政令第三百二十一号）

:enact-statement:内閣は、証券取引法（昭和二十三年法律第二十五号）第二条第八項の規定に基づき、この政令を制定する。

第一条　金融商品取引法（以下「法」という。）第二条第一項第二十一号に規定する政令で定める者は、次に掲げる者とする。
`;
        const { analysis } = await analyzeLawtext(lawtext);

        // The enact statement refers to the law by the old title "証券取引法" (renamed to "金融商品取引法").
        assert.deepStrictEqual(
            analysis.errors.map(e => e.message).filter(m => m.startsWith("processLawRef:")),
            ["processLawRef: 法令番号の前の法令名が、法令番号「昭和二十三年法律第二十五号」の法令の題名「金融商品取引法」と一致しません。"],
        );

        // "金融商品取引法" in Article 1 does not match the LawTitle declared in the enact statement,
        // and is linked by the law list.
        assert.deepStrictEqual(
            declarationsOf(analysis, "法").map(d => [d.type, d.value?.isCandidate === false && d.value.text]),
            [["LawTitle", "昭和二十三年法律第二十五号"]],
        );
    });
});

describe("Test processLawTitleBeforePointerRanges", () => {

    it("Success case: law title without LawNum immediately followed by PointerRanges (resolved by the law list)", async () => {

        const lawtext = `\
地方検察庁支部設置規則
（昭和二十二年司法省令第四十二号）

検察庁法第二条第四項の規定により、別表上欄記載の各地方裁判所支部に対応して別表下欄記載の各地方検察庁支部をそれぞれ設置する。
`;
        const { analysis } = await analyzeLawtext(lawtext);

        // Only the law title is wrapped by the LawRef (no declaration).
        assert.deepStrictEqual(lawRefsOf(analysis), [
            {
                text: "検察庁法",
                suggestedLawTitle: "検察庁法",
                lawNum: "昭和二十二年法律第六十一号",
            },
        ]);

        assert.deepStrictEqual(pfsOf(analysis), [
            { name: "第二条", targetScope: "external", targetLawNum: "昭和二十二年法律第六十一号" },
            { name: "第四項", targetScope: "external", targetLawNum: "昭和二十二年法律第六十一号" },
        ]);

        // The link by a law title without LawNum is recorded, since it is a guess from the law title.
        assert.deepStrictEqual(lawTitleMessagesOf(analysis), ["processLawTitleBeforePointerRanges: 法令番号のない法令名「検察庁法」を、法令の一覧の題名から、法令番号「昭和二十二年法律第六十一号」の法令に結び付けました。"]);
    });

    it("Success case: law title in the middle of a text and in parentheses", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
第一条　次に掲げる地方警務官（警察法第五十六条第一項に規定する地方警務官をいう。）を除く。

第二条　当該第一種贈与認定個人事業者の相続人又は民法第九百五十一条の法人は、報告書を提出しなければならない。
`;
        const { analysis } = await analyzeLawtext(lawtext);

        assert.deepStrictEqual(
            lawRefsOf(analysis).map(({ text, lawNum }) => [text, lawNum]),
            [
                ["警察法", "昭和二十九年法律第百六十二号"],
                ["民法", "明治二十九年法律第八十九号"],
            ],
        );

        assert.deepStrictEqual(pfsOf(analysis), [
            { name: "第五十六条", targetScope: "external", targetLawNum: "昭和二十九年法律第百六十二号" },
            { name: "第一項", targetScope: "external", targetLawNum: "昭和二十九年法律第百六十二号" },
            { name: "第九百五十一条", targetScope: "external", targetLawNum: "明治二十九年法律第八十九号" },
        ]);
    });

    it("Success case: longest law title is chosen (in parentheses in PointerRanges)", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
教育職員免許法施行法施行規則
（昭和二十九年文部省令第二十七号）

第二条　施行法第二条第二項に規定する教科については、次の表の基準に基いて定めなければならない。

  :table-struct:
    * - 第一欄
      - 第二欄
    * - 第二十五号（学校教育法施行規則第百二条の場合に限る。）
      - 成績良好な旨の出身学校長又は実務証明責任者の証明のある教科
`;
        const { analysis } = await analyzeLawtext(lawtext);

        // "学校教育法施行規則", not "学校教育法".
        // The parentheses including the law title are inside the PointerRanges "第二十五号（…）".
        assert.deepStrictEqual(
            lawRefsOf(analysis).map(({ text, lawNum }) => [text, lawNum]),
            [["学校教育法施行規則", "昭和二十二年文部省令第十一号"]],
        );

        // (The nested PointerRanges is also included in pointerRangesList, so the PF's are deduplicated.)
        assert.deepStrictEqual(
            [...new Set(pfsOf(analysis).filter(pf => pf.name === "第百二条").map(pf => JSON.stringify(pf)))].map(pf => JSON.parse(pf)),
            [{ name: "第百二条", targetScope: "external", targetLawNum: "昭和二十二年文部省令第十一号" }],
        );
    });

    it("Success case: law title declared with LawNum is kept as VarRef", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
地方自治法施行令
（昭和二十二年政令第十六号）

:enact-statement:内閣は、地方自治法（昭和二十二年法律第六十七号）の規定に基き、この政令を制定する。

第一条　地方自治法第百八十条の四第二項の規定により
`;
        const { analysis } = await analyzeLawtext(lawtext);

        // "地方自治法" in Article 1 is already a VarRef referring to the declaration in the enact statement,
        // and is not processed by processLawTitleBeforePointerRanges.
        assert.deepStrictEqual(
            analysis.variableReferences.map(v => v.attr.refName),
            ["地方自治法"],
        );
        assert.deepStrictEqual(
            lawRefsOf(analysis).map(({ text, lawNum }) => [text, lawNum]),
            [["地方自治法（昭和二十二年法律第六十七号）", "昭和二十二年法律第六十七号"]],
        );
        assert.deepStrictEqual(
            pfsOf(analysis).filter(pf => pf.name === "第百八十条の四"),
            [{ name: "第百八十条の四", targetScope: "external", targetLawNum: "昭和二十二年法律第六十七号" }],
        );
        assert.deepStrictEqual(lawTitleMessagesOf(analysis), []);
    });

    it("Success case: law title referred with LawNum after the reference", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
第一条　検察庁法第二条第四項の規定により

第二条　検察庁法（昭和二十二年法律第六十一号）第二条の規定による
`;
        const { analysis } = await analyzeLawtext(lawtext);

        // Out of the scope of the declaration in Article 2 (not a VarRef), and resolved by the LawRef with LawNum.
        assert.deepStrictEqual(
            pfsOf(analysis).filter(pf => pf.name === "第四項"),
            [{ name: "第四項", targetScope: "external", targetLawNum: "昭和二十二年法律第六十一号" }],
        );
        assert.deepStrictEqual(lawTitleMessagesOf(analysis), ["processLawTitleBeforePointerRanges: 法令番号のない法令名「検察庁法」を、同じ法令の中で法令番号とともに引用された法令名又は法令番号とともに定められた略称から、法令番号「昭和二十二年法律第六十一号」の法令に結び付けました。"]);
    });

    it("Success case: ambiguous law title is not linked", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
第一条　集落地域整備法施行規則第一条の規定により
`;
        const { analysis } = await analyzeLawtext(lawtext);

        // "集落地域整備法施行規則" matches multiple laws in the law list
        assert.deepStrictEqual(lawRefsOf(analysis), []);
        // Since the law title is not linked, "第一条" falls back to this law's Article 1 (internal).
        // This is the current behavior described in the issue "unresolved law name falls back to internal",
        // and to be changed (to be unresolved) when the issue is fixed.
        assert.deepStrictEqual(
            pfsOf(analysis),
            [{ name: "第一条", targetScope: "internal", targetLawNum: undefined }],
        );
        assert.deepStrictEqual(lawTitleMessagesOf(analysis), []);
    });

    it("Success case: alias declared with LawNum is not used out of its scope", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
第一条　配偶者が受給権を有している受給権者（経過措置政令第二十五条各号に掲げる給付を受ける権利を有する者を除く。）にあつては、届書を提出しなければならない。

第二条　国民年金法等の一部を改正する法律の施行に伴う経過措置に関する政令（昭和六十一年政令第五十四号。以下「経過措置政令」という。）第八十四条第三項の規定に該当するに至つたときは、十日以内に届け出なければならない。
`;
        const { analysis } = await analyzeLawtext(lawtext);

        // "経過措置政令" in Article 1 is out of the scope of the alias declared in Article 2
        // (and is not a title in the law list), so it is not linked.
        assert.deepStrictEqual(
            pfsOf(analysis).filter(pf => pf.name === "第二十五条"),
            [{ name: "第二十五条", targetScope: undefined, targetLawNum: undefined }],
        );
        assert.deepStrictEqual(lawTitleMessagesOf(analysis), []);
    });
});
