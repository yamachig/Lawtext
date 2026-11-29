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
