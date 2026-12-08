import { assert } from "chai";
import type * as std from "../../law/std/index.ts";
import type { JsonEL } from "../../node/el/jsonEL.ts";
import getSentenceEnvs from "../getSentenceEnvs.ts";
import detectDeclarations from "../detectDeclarations/index.ts";
import { parse } from "../../parser/lawtext.ts";
import detectVariableReferences from "./index.ts";
import { assertELVaridity } from "../../parser/std/testHelper.ts";
import getPointerEnvs from "../pointerEnvs/getPointerEnvs.ts";
import getScope from "../pointerEnvs/getScope.ts";
import detectPointers from "../detectPointers.ts";
import { analyze, getLawTitleLength } from "../index.ts";
import xmlToEL from "../../node/el/xmlToEL.ts";

const analyzeXML = async (xml: string) => analyze({ elToBeModified: xmlToEL(xml) as std.StdEL | std.__EL });

describe("Test detectVariableReferences", () => {

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
  （文書等の閲覧）
第十八条　当事者及び当該不利益処分がされた場合に自己の利益を害されることとなる参加人（以下この条及び第二十四条第三項において「当事者等」という。）は、聴聞の通知があった時から聴聞が終結する時までの間、行政庁に対し、当該事案についてした調査の結果に係る調書その他の当該不利益処分の原因となる事実を証する資料の閲覧を求めることができる。この場合において、行政庁は、第三者の利益を害するおそれがあるときその他正当な理由があるときでなければ、その閲覧を拒むことができない。
２　前項の規定は、当事者等が聴聞の期日における審理の進行に応じて必要となった資料の閲覧を更に求めることを妨げない。
３　行政庁は、前二項の閲覧について日時及び場所を指定することができる。

  （聴聞調書及び報告書）
第二十四条　主宰者は、聴聞の審理の経過を記載した調書を作成し、当該調書において、不利益処分の原因となる事実に対する当事者及び参加人の陳述の要旨を明らかにしておかなければならない。
２　前項の調書は、聴聞の期日における審理が行われた場合には各期日ごとに、当該審理が行われなかった場合には聴聞の終結後速やかに作成しなければならない。
３　主宰者は、聴聞の終結後速やかに、不利益処分の原因となる事実に対する当事者等の主張に理由があるかどうかについての意見を記載した報告書を作成し、第一項の調書とともに行政庁に提出しなければならない。
４　当事者又は参加人は、第一項の調書及び前項の報告書の閲覧を求めることができる。
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_0-text_58_62",
                    type: "Keyword",
                    name: "当事者等",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":63},\"end\":{\"sentenceIndex\":4,\"textOffset\":0}},{\"start\":{\"sentenceIndex\":6,\"textOffset\":0},\"end\":{\"sentenceIndex\":7,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":0,\"textOffset\":58},\"end\":{\"sentenceIndex\":0,\"textOffset\":62}}",
                    value: "{\"isCandidate\":true,\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":0,\"textOffset\":0},\"end\":{\"sentenceIndex\":0,\"textOffset\":40}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["当事者等"],
                    },
                ],
            },

        ];

        const expected: JsonEL[] = [
            {
                tag: "____VarRef",
                attr: {
                    refName: "当事者等",
                    declarationID: "decl-sentence_0-text_58_62",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":2,\"textOffset\":7},\"end\":{\"sentenceIndex\":2,\"textOffset\":11}}",
                },
                children: ["当事者等"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "当事者等",
                    declarationID: "decl-sentence_0-text_58_62",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":6,\"textOffset\":33},\"end\":{\"sentenceIndex\":6,\"textOffset\":37}}",
                },
                children: ["当事者等"],
            },
        ] ;
        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        const varRefs = result.value.varRefs.sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(varRefs.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            varRefs.map(r => r.json(true)),
            expected,
        );

        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
  （定義）
第二条　この法律において、次の各号に掲げる用語の意義は、当該各号に定めるところによる。
  八　命令等　内閣又は行政機関が定める次に掲げるものをいう。
    イ　法律に基づく命令（処分の要件を定める告示を含む。次条第二項において単に「命令」という。）又は規則

第三条　次に掲げる処分及び行政指導については、次章から第四章の二までの規定は、適用しない。
２　次に掲げる命令等を定める行為については、第六章の規定は、適用しない。
  一　法律の施行期日について定める政令
  二　恩赦に関する命令
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_1-text_0_3",
                    type: "Keyword",
                    name: "命令等",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":0},\"end\":{\"sentenceIndex\":8,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":1,\"textOffset\":0},\"end\":{\"sentenceIndex\":1,\"textOffset\":3}}",
                    value: "{\"isCandidate\":false,\"text\":\"内閣又は行政機関が定める次に掲げるもの\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":2,\"textOffset\":0},\"end\":{\"sentenceIndex\":2,\"textOffset\":19}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["命令等"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_3-text_36_38",
                    type: "Keyword",
                    name: "命令",
                    scope: "[{\"start\":{\"sentenceIndex\":5,\"textOffset\":0},\"end\":{\"sentenceIndex\":8,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":3,\"textOffset\":36},\"end\":{\"sentenceIndex\":3,\"textOffset\":38}}",
                    value: "{\"isCandidate\":true,\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":3,\"textOffset\":0},\"end\":{\"sentenceIndex\":3,\"textOffset\":24}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["命令"],
                    },
                ],
            },
        ];

        const expected: JsonEL[] = [
            {
                tag: "____VarRef",
                attr: {
                    refName: "命令等",
                    declarationID: "decl-sentence_1-text_0_3",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":5,\"textOffset\":5},\"end\":{\"sentenceIndex\":5,\"textOffset\":8}}",
                },
                children: ["命令等"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "命令",
                    declarationID: "decl-sentence_3-text_36_38",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":7,\"textOffset\":6},\"end\":{\"sentenceIndex\":7,\"textOffset\":8}}",
                },
                children: ["命令"],
            },
        ]
          ;
        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        const varRefs = result.value.varRefs.sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(varRefs.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            varRefs.map(r => r.json(true)),
            expected,
        );

        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
      附　則　抄

  （施行期日）
１　この法律は、公布の日から起算して三十日を経過した日から施行する。

  （無線電信法の廃止）
２　無線電信法（大正四年法律第二十六号。以下「旧法」という。）は、廃止する。

  （旧法の罰則の適用）
４　この法律の施行前にした行為に対する罰則の適用については、旧法は、この法律施行後も、なおその効力を有する。
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_1-text_21_23",
                    type: "LawTitle",
                    name: "旧法",
                    scope: "[{\"start\":{\"sentenceIndex\":1,\"textOffset\":24},\"end\":{\"sentenceIndex\":3,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":1,\"textOffset\":21},\"end\":{\"sentenceIndex\":1,\"textOffset\":23}}",
                    value: "{\"isCandidate\":false,\"text\":\"大正四年法律第二十六号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":1,\"textOffset\":6},\"end\":{\"sentenceIndex\":1,\"textOffset\":17}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["旧法"],
                    },
                ],
            },
        ];

        const expected: JsonEL[] = [
            {
                tag: "____VarRef",
                attr: {
                    refName: "旧法",
                    declarationID: "decl-sentence_1-text_21_23",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":2,\"textOffset\":28},\"end\":{\"sentenceIndex\":2,\"textOffset\":30}}",
                },
                children: ["旧法"],
            },
        ];
        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        const varRefs = result.value.varRefs.sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(varRefs.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            varRefs.map(r => r.json(true)),
            expected,
        );

        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
  （定義）
第二条　この法律及びこの法律に基づく命令の規定の解釈に関しては、次の定義に従うものとする。
  五　「無線局」とは、無線設備及び無線設備の操作を行う者の総体をいう。但し、受信のみを目的とするものを含まない。

      附　則　抄

  （無線電信法の廃止）
２　無線電信法（大正四年法律第二十六号。以下「旧法」という。）は、廃止する。

  （旧法の罰則の適用）
４　この法律の施行前にした行為に対する罰則の適用については、旧法は、この法律施行後も、なおその効力を有する。

  （無線従事者に関する経過規定）
５　この法律施行の際、現に無線通信士資格検定規則（昭和六年逓信省令第八号）の規定によつて第一級、第二級、第三級、電話級又は聴守員級の無線通信士の資格を有する者は、この法律施行の日に、それぞれこの法律の規定による第一級無線通信士、第二級無線通信士、第三級無線通信士、電話級無線通信士又は聴守員級無線通信士の免許を受けたものとみなす。

６　旧電気通信技術者資格検定規則（昭和十五年逓信省令第十三号）廃止の際（昭和二十四年六月一日）、現に同規則の規定によつて第一級若しくは第二級の電気通信技術者の資格又は第三級（無線）の電気通信技術者の資格を有していた者は、この法律施行の日に、それぞれこの法律の規定による第一級無線技術士又は第二級無線技術士の免許を受けたものとみなす。

  （この法律の施行前になした処分等）
９　第五項又は第六項に規定するものの外、旧法又はこれに基く命令の規定に基く処分、手続その他の行為は、この法律中これに相当する規定があるときは、この法律によつてしたものとみなす。この場合において、無線局（船舶安全法第四条の船舶及び漁船の操業区域の制限に関する政令第五条の漁船の船舶無線電信局を除く。）の免許の有効期間は、第十三条第一項の規定にかかわらず、この法律施行の日から起算して一年以上三年以内において無線局の種別ごとに郵政省令で定める期間とする。

  （電報の事業に関する経過措置）
１３　電気通信事業法附則第五条第一項の規定により電報の事業が電気通信事業とみなされる間は、第二十七条の三十五第一項、第百二条の二第一項第一号及び第百八条の二第一項に規定する電気通信業務には、当該電報の事業に係る業務が含まれるものとする。

      附　則　（昭和六二年六月二日法律第五五号）　抄

  （施行期日）
１　この法律は、公布の日から起算して六月を超えない範囲内において政令で定める日から施行する。ただし、第十三条の改正規定及び附則第四項の規定は、公布の日から施行する。

  （経過措置）
２　この法律の施行の際現に免許を受けている無線局のうち、改正後の電波法（以下「新法」という。）第四条第三号の郵政省令で定める無線局に該当するものの無線設備は、この法律の施行の日に、新法第三十八条の二第一項の規定による技術基準適合証明を受け、かつ、新法第四条の二第一項の規定による呼出符号又は呼出名称の指定を受けたものとみなす。

３　前項の無線局の免許は、この法律の施行の日に、その効力を失う。

４　第十三条の改正規定の施行の際現に新法第十三条第二項の無線局の免許を受けている者は、当該無線局の免許状に記載された免許の有効期間に関する事項については、新法第二十一条の規定による訂正を受けることを要しない。

５　この法律の施行前にした行為に対する罰則の適用については、なお従前の例による。
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_1-text_1_4",
                    type: "Keyword",
                    name: "無線局",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":0},\"end\":{\"sentenceIndex\":10,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":1,\"textOffset\":1},\"end\":{\"sentenceIndex\":1,\"textOffset\":4}}",
                    value: "{\"isCandidate\":false,\"text\":\"無線設備及び無線設備の操作を行う者の総体\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":1,\"textOffset\":8},\"end\":{\"sentenceIndex\":1,\"textOffset\":28}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["無線局"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_3-text_21_23",
                    type: "LawTitle",
                    name: "旧法",
                    scope: "[{\"start\":{\"sentenceIndex\":3,\"textOffset\":24},\"end\":{\"sentenceIndex\":10,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":3,\"textOffset\":21},\"end\":{\"sentenceIndex\":3,\"textOffset\":23}}",
                    value: "{\"isCandidate\":false,\"text\":\"大正四年法律第二十六号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":3,\"textOffset\":6},\"end\":{\"sentenceIndex\":3,\"textOffset\":17}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["旧法"],
                    },
                ],
            },
        ];

        const expected: JsonEL[] = [
            {
                tag: "____VarRef",
                attr: {
                    refName: "旧法",
                    declarationID: "decl-sentence_3-text_21_23",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":4,\"textOffset\":28},\"end\":{\"sentenceIndex\":4,\"textOffset\":30}}",
                },
                children: ["旧法"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "旧法",
                    declarationID: "decl-sentence_3-text_21_23",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":7,\"textOffset\":18},\"end\":{\"sentenceIndex\":7,\"textOffset\":20}}",
                },
                children: ["旧法"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "無線局",
                    declarationID: "decl-sentence_1-text_1_4",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":8,\"textOffset\":9},\"end\":{\"sentenceIndex\":8,\"textOffset\":12}}",
                },
                children: ["無線局"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "無線局",
                    declarationID: "decl-sentence_1-text_1_4",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":8,\"textOffset\":114},\"end\":{\"sentenceIndex\":8,\"textOffset\":117}}",
                },
                children: ["無線局"],
            },
        ];
        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        const varRefs = result.value.varRefs.sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(varRefs.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            varRefs.map(r => r.json(true)),
            expected,
        );

        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
  （目的等）
第一条　この法律は、処分、行政指導及び届出に関する手続並びに命令等を定める手続に関し、共通する事項を定めることによって、行政運営における公正の確保と透明性（行政上の意思決定について、その内容及び過程が国民にとって明らかであることをいう。第四十六条において同じ。）の向上を図り、もって国民の権利利益の保護に資することを目的とする。
２　処分、行政指導及び届出に関する手続並びに命令等を定める手続に関しこの法律に規定する事項について、他の法律に特別の定めがある場合は、その定めるところによる。

  （定義）
第二条　この法律において、次の各号に掲げる用語の意義は、当該各号に定めるところによる。
  一　法令　法律、法律に基づく命令（告示を含む。）、条例及び地方公共団体の執行機関の規則（規程を含む。以下「規則」という。）をいう。
  二　処分　行政庁の処分その他公権力の行使に当たる行為をいう。
  三　申請　法令に基づき、行政庁の許可、認可、免許その他の自己に対し何らかの利益を付与する処分（以下「許認可等」という。）を求める行為であって、当該行為に対して行政庁が諾否の応答をすべきこととされているものをいう。
  四　不利益処分　行政庁が、法令に基づき、特定の者を名あて人として、直接に、これに義務を課し、又はその権利を制限する処分をいう。ただし、次のいずれかに該当するものを除く。
    イ　事実上の行為及び事実上の行為をするに当たりその範囲、時期等を明らかにするために法令上必要とされている手続としての処分
    ロ　申請により求められた許認可等を拒否する処分その他申請に基づき当該申請をした者を名あて人としてされる処分
    ハ　名あて人となるべき者の同意の下にすることとされている処分
    ニ　許認可等の効力を失わせる処分であって、当該許認可等の基礎となった事実が消滅した旨の届出があったことを理由としてされるもの
  五　行政機関　次に掲げる機関をいう。
    イ　法律の規定に基づき内閣に置かれる機関若しくは内閣の所轄の下に置かれる機関、宮内庁、内閣府設置法（平成十一年法律第八十九号）第四十九条第一項若しくは第二項に規定する機関、国家行政組織法（昭和二十三年法律第百二十号）第三条第二項に規定する機関、会計検査院若しくはこれらに置かれる機関又はこれらの機関の職員であって法律上独立に権限を行使することを認められた職員
    ロ　地方公共団体の機関（議会を除く。）
  六　行政指導　行政機関がその任務又は所掌事務の範囲内において一定の行政目的を実現するため特定の者に一定の作為又は不作為を求める指導、勧告、助言その他の行為であって処分に該当しないものをいう。
  七　届出　行政庁に対し一定の事項の通知をする行為（申請に該当するものを除く。）であって、法令により直接に当該通知が義務付けられているもの（自己の期待する一定の法律上の効果を発生させるためには当該通知をすべきこととされているものを含む。）をいう。
  八　命令等　内閣又は行政機関が定める次に掲げるものをいう。
    イ　法律に基づく命令（処分の要件を定める告示を含む。次条第二項において単に「命令」という。）又は規則
    ロ　審査基準（申請により求められた許認可等をするかどうかをその法令の定めに従って判断するために必要とされる基準をいう。以下同じ。）
    ハ　処分基準（不利益処分をするかどうか又はどのような不利益処分とするかについてその法令の定めに従って判断するために必要とされる基準をいう。以下同じ。）
    ニ　行政指導指針（同一の行政目的を実現するため一定の条件に該当する複数の者に対し行政指導をしようとするときにこれらの行政指導に共通してその内容となるべき事項をいう。以下同じ。）
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_0-text_70_73",
                    type: "Keyword",
                    name: "透明性",
                    scope: "[]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":0,\"textOffset\":70},\"end\":{\"sentenceIndex\":0,\"textOffset\":73}}",
                    value: "{\"isCandidate\":true,\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":0,\"textOffset\":74},\"end\":{\"sentenceIndex\":0,\"textOffset\":114}}}",
                },
                children: ["透明性"],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_3-text_0_2",
                    type: "Keyword",
                    name: "法令",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":0},\"end\":{\"sentenceIndex\":30,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":3,\"textOffset\":0},\"end\":{\"sentenceIndex\":3,\"textOffset\":2}}",
                    value: "{\"isCandidate\":false,\"text\":\"法律、法律に基づく命令（告示を含む。）、条例及び地方公共団体の執行機関の規則（規程を含む。以下「規則」という。）\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":4,\"textOffset\":0},\"end\":{\"sentenceIndex\":4,\"textOffset\":56}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["法令"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_4-text_48_50",
                    type: "Keyword",
                    name: "規則",
                    scope: "[{\"start\":{\"sentenceIndex\":4,\"textOffset\":51},\"end\":{\"sentenceIndex\":30,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":4,\"textOffset\":48},\"end\":{\"sentenceIndex\":4,\"textOffset\":50}}",
                    value: "{\"isCandidate\":true,\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":4,\"textOffset\":0},\"end\":{\"sentenceIndex\":4,\"textOffset\":47}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["規則"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_5-text_0_2",
                    type: "Keyword",
                    name: "処分",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":0},\"end\":{\"sentenceIndex\":30,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":5,\"textOffset\":0},\"end\":{\"sentenceIndex\":5,\"textOffset\":2}}",
                    value: "{\"isCandidate\":false,\"text\":\"行政庁の処分その他公権力の行使に当たる行為\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":6,\"textOffset\":0},\"end\":{\"sentenceIndex\":6,\"textOffset\":21}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["処分"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_7-text_0_2",
                    type: "Keyword",
                    name: "申請",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":0},\"end\":{\"sentenceIndex\":30,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":7,\"textOffset\":0},\"end\":{\"sentenceIndex\":7,\"textOffset\":2}}",
                    value: "{\"isCandidate\":false,\"text\":\"法令に基づき、行政庁の許可、認可、免許その他の自己に対し何らかの利益を付与する処分（以下「許認可等」という。）を求める行為であって、当該行為に対して行政庁が諾否の応答をすべきこととされているもの\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":8,\"textOffset\":0},\"end\":{\"sentenceIndex\":8,\"textOffset\":97}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["申請"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_8-text_45_49",
                    type: "Keyword",
                    name: "許認可等",
                    scope: "[{\"start\":{\"sentenceIndex\":8,\"textOffset\":50},\"end\":{\"sentenceIndex\":30,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":8,\"textOffset\":45},\"end\":{\"sentenceIndex\":8,\"textOffset\":49}}",
                    value: "{\"isCandidate\":true,\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":8,\"textOffset\":0},\"end\":{\"sentenceIndex\":8,\"textOffset\":44}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["許認可等"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_9-text_0_5",
                    type: "Keyword",
                    name: "不利益処分",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":0},\"end\":{\"sentenceIndex\":30,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":9,\"textOffset\":0},\"end\":{\"sentenceIndex\":9,\"textOffset\":5}}",
                    value: "{\"isCandidate\":false,\"text\":\"行政庁が、法令に基づき、特定の者を名あて人として、直接に、これに義務を課し、又はその権利を制限する処分をいう。ただし、次のいずれかに該当するものを除く。\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":10,\"textOffset\":0},\"end\":{\"sentenceIndex\":11,\"textOffset\":21}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["不利益処分"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_16-text_0_4",
                    type: "Keyword",
                    name: "行政機関",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":0},\"end\":{\"sentenceIndex\":30,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":16,\"textOffset\":0},\"end\":{\"sentenceIndex\":16,\"textOffset\":4}}",
                    value: "{\"isCandidate\":false,\"text\":\"次に掲げる機関\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":17,\"textOffset\":0},\"end\":{\"sentenceIndex\":17,\"textOffset\":7}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["行政機関"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_18-text_41_47",
                    type: "LawTitle",
                    name: "内閣府設置法",
                    scope: "[{\"start\":{\"sentenceIndex\":18,\"textOffset\":60},\"end\":{\"sentenceIndex\":30,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":18,\"textOffset\":41},\"end\":{\"sentenceIndex\":18,\"textOffset\":47}}",
                    value: "{\"isCandidate\":false,\"text\":\"平成十一年法律第八十九号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":18,\"textOffset\":48},\"end\":{\"sentenceIndex\":18,\"textOffset\":60}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["内閣府設置法"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_18-text_84_91",
                    type: "LawTitle",
                    name: "国家行政組織法",
                    scope: "[{\"start\":{\"sentenceIndex\":18,\"textOffset\":105},\"end\":{\"sentenceIndex\":30,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":18,\"textOffset\":84},\"end\":{\"sentenceIndex\":18,\"textOffset\":91}}",
                    value: "{\"isCandidate\":false,\"text\":\"昭和二十三年法律第百二十号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":18,\"textOffset\":92},\"end\":{\"sentenceIndex\":18,\"textOffset\":105}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["国家行政組織法"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_20-text_0_4",
                    type: "Keyword",
                    name: "行政指導",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":0},\"end\":{\"sentenceIndex\":30,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":20,\"textOffset\":0},\"end\":{\"sentenceIndex\":20,\"textOffset\":4}}",
                    value: "{\"isCandidate\":false,\"text\":\"行政機関がその任務又は所掌事務の範囲内において一定の行政目的を実現するため特定の者に一定の作為又は不作為を求める指導、勧告、助言その他の行為であって処分に該当しないもの\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":21,\"textOffset\":0},\"end\":{\"sentenceIndex\":21,\"textOffset\":84}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["行政指導"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_22-text_0_2",
                    type: "Keyword",
                    name: "届出",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":0},\"end\":{\"sentenceIndex\":30,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":22,\"textOffset\":0},\"end\":{\"sentenceIndex\":22,\"textOffset\":2}}",
                    value: "{\"isCandidate\":false,\"text\":\"行政庁に対し一定の事項の通知をする行為（申請に該当するものを除く。）であって、法令により直接に当該通知が義務付けられているもの（自己の期待する一定の法律上の効果を発生させるためには当該通知をすべきこととされているものを含む。）\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":23,\"textOffset\":0},\"end\":{\"sentenceIndex\":23,\"textOffset\":113}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["届出"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_24-text_0_3",
                    type: "Keyword",
                    name: "命令等",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":0},\"end\":{\"sentenceIndex\":30,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":24,\"textOffset\":0},\"end\":{\"sentenceIndex\":24,\"textOffset\":3}}",
                    value: "{\"isCandidate\":false,\"text\":\"内閣又は行政機関が定める次に掲げるもの\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":25,\"textOffset\":0},\"end\":{\"sentenceIndex\":25,\"textOffset\":19}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["命令等"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_26-text_36_38",
                    type: "Keyword",
                    name: "命令",
                    scope: "[]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":26,\"textOffset\":36},\"end\":{\"sentenceIndex\":26,\"textOffset\":38}}",
                    value: "{\"isCandidate\":true,\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":26,\"textOffset\":0},\"end\":{\"sentenceIndex\":26,\"textOffset\":24}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["命令"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_27-text_0_4",
                    type: "Keyword",
                    name: "審査基準",
                    scope: "[{\"start\":{\"sentenceIndex\":27,\"textOffset\":62},\"end\":{\"sentenceIndex\":30,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":27,\"textOffset\":0},\"end\":{\"sentenceIndex\":27,\"textOffset\":4}}",
                    value: "{\"isCandidate\":true,\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":27,\"textOffset\":5},\"end\":{\"sentenceIndex\":27,\"textOffset\":62}}}",
                },
                children: ["審査基準"],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_28-text_0_4",
                    type: "Keyword",
                    name: "処分基準",
                    scope: "[{\"start\":{\"sentenceIndex\":28,\"textOffset\":72},\"end\":{\"sentenceIndex\":30,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":28,\"textOffset\":0},\"end\":{\"sentenceIndex\":28,\"textOffset\":4}}",
                    value: "{\"isCandidate\":true,\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":28,\"textOffset\":5},\"end\":{\"sentenceIndex\":28,\"textOffset\":72}}}",
                },
                children: ["処分基準"],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_29-text_0_6",
                    type: "Keyword",
                    name: "行政指導指針",
                    scope: "[{\"start\":{\"sentenceIndex\":29,\"textOffset\":85},\"end\":{\"sentenceIndex\":30,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":29,\"textOffset\":0},\"end\":{\"sentenceIndex\":29,\"textOffset\":6}}",
                    value: "{\"isCandidate\":true,\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":29,\"textOffset\":7},\"end\":{\"sentenceIndex\":29,\"textOffset\":85}}}",
                },
                children: ["行政指導指針"],
            },
        ];

        const expected: JsonEL[] = [
            {
                tag: "____VarRef",
                attr: {
                    refName: "処分",
                    declarationID: "decl-sentence_5-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":0,\"textOffset\":6},\"end\":{\"sentenceIndex\":0,\"textOffset\":8}}",
                },
                children: ["処分"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "行政指導",
                    declarationID: "decl-sentence_20-text_0_4",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":0,\"textOffset\":9},\"end\":{\"sentenceIndex\":0,\"textOffset\":13}}",
                },
                children: ["行政指導"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "届出",
                    declarationID: "decl-sentence_22-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":0,\"textOffset\":15},\"end\":{\"sentenceIndex\":0,\"textOffset\":17}}",
                },
                children: ["届出"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "命令等",
                    declarationID: "decl-sentence_24-text_0_3",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":0,\"textOffset\":26},\"end\":{\"sentenceIndex\":0,\"textOffset\":29}}",
                },
                children: ["命令等"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "処分",
                    declarationID: "decl-sentence_5-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":1,\"textOffset\":0},\"end\":{\"sentenceIndex\":1,\"textOffset\":2}}",
                },
                children: ["処分"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "行政指導",
                    declarationID: "decl-sentence_20-text_0_4",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":1,\"textOffset\":3},\"end\":{\"sentenceIndex\":1,\"textOffset\":7}}",
                },
                children: ["行政指導"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "届出",
                    declarationID: "decl-sentence_22-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":1,\"textOffset\":9},\"end\":{\"sentenceIndex\":1,\"textOffset\":11}}",
                },
                children: ["届出"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "命令等",
                    declarationID: "decl-sentence_24-text_0_3",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":1,\"textOffset\":20},\"end\":{\"sentenceIndex\":1,\"textOffset\":23}}",
                },
                children: ["命令等"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "処分",
                    declarationID: "decl-sentence_5-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":6,\"textOffset\":4},\"end\":{\"sentenceIndex\":6,\"textOffset\":6}}",
                },
                children: ["処分"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "法令",
                    declarationID: "decl-sentence_3-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":8,\"textOffset\":0},\"end\":{\"sentenceIndex\":8,\"textOffset\":2}}",
                },
                children: ["法令"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "処分",
                    declarationID: "decl-sentence_5-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":8,\"textOffset\":39},\"end\":{\"sentenceIndex\":8,\"textOffset\":41}}",
                },
                children: ["処分"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "法令",
                    declarationID: "decl-sentence_3-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":10,\"textOffset\":5},\"end\":{\"sentenceIndex\":10,\"textOffset\":7}}",
                },
                children: ["法令"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "処分",
                    declarationID: "decl-sentence_5-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":10,\"textOffset\":49},\"end\":{\"sentenceIndex\":10,\"textOffset\":51}}",
                },
                children: ["処分"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "法令",
                    declarationID: "decl-sentence_3-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":12,\"textOffset\":39},\"end\":{\"sentenceIndex\":12,\"textOffset\":41}}",
                },
                children: ["法令"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "処分",
                    declarationID: "decl-sentence_5-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":12,\"textOffset\":56},\"end\":{\"sentenceIndex\":12,\"textOffset\":58}}",
                },
                children: ["処分"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "申請",
                    declarationID: "decl-sentence_7-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":13,\"textOffset\":0},\"end\":{\"sentenceIndex\":13,\"textOffset\":2}}",
                },
                children: ["申請"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "許認可等",
                    declarationID: "decl-sentence_8-text_45_49",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":13,\"textOffset\":10},\"end\":{\"sentenceIndex\":13,\"textOffset\":14}}",
                },
                children: ["許認可等"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "処分",
                    declarationID: "decl-sentence_5-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":13,\"textOffset\":19},\"end\":{\"sentenceIndex\":13,\"textOffset\":21}}",
                },
                children: ["処分"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "申請",
                    declarationID: "decl-sentence_7-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":13,\"textOffset\":24},\"end\":{\"sentenceIndex\":13,\"textOffset\":26}}",
                },
                children: ["申請"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "申請",
                    declarationID: "decl-sentence_7-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":13,\"textOffset\":32},\"end\":{\"sentenceIndex\":13,\"textOffset\":34}}",
                },
                children: ["申請"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "処分",
                    declarationID: "decl-sentence_5-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":13,\"textOffset\":49},\"end\":{\"sentenceIndex\":13,\"textOffset\":51}}",
                },
                children: ["処分"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "処分",
                    declarationID: "decl-sentence_5-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":14,\"textOffset\":26},\"end\":{\"sentenceIndex\":14,\"textOffset\":28}}",
                },
                children: ["処分"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "許認可等",
                    declarationID: "decl-sentence_8-text_45_49",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":15,\"textOffset\":0},\"end\":{\"sentenceIndex\":15,\"textOffset\":4}}",
                },
                children: ["許認可等"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "処分",
                    declarationID: "decl-sentence_5-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":15,\"textOffset\":12},\"end\":{\"sentenceIndex\":15,\"textOffset\":14}}",
                },
                children: ["処分"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "許認可等",
                    declarationID: "decl-sentence_8-text_45_49",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":15,\"textOffset\":21},\"end\":{\"sentenceIndex\":15,\"textOffset\":25}}",
                },
                children: ["許認可等"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "届出",
                    declarationID: "decl-sentence_22-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":15,\"textOffset\":41},\"end\":{\"sentenceIndex\":15,\"textOffset\":43}}",
                },
                children: ["届出"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "行政機関",
                    declarationID: "decl-sentence_16-text_0_4",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":21,\"textOffset\":0},\"end\":{\"sentenceIndex\":21,\"textOffset\":4}}",
                },
                children: ["行政機関"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "処分",
                    declarationID: "decl-sentence_5-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":21,\"textOffset\":74},\"end\":{\"sentenceIndex\":21,\"textOffset\":76}}",
                },
                children: ["処分"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "申請",
                    declarationID: "decl-sentence_7-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":23,\"textOffset\":20},\"end\":{\"sentenceIndex\":23,\"textOffset\":22}}",
                },
                children: ["申請"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "法令",
                    declarationID: "decl-sentence_3-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":23,\"textOffset\":39},\"end\":{\"sentenceIndex\":23,\"textOffset\":41}}",
                },
                children: ["法令"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "行政機関",
                    declarationID: "decl-sentence_16-text_0_4",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":25,\"textOffset\":4},\"end\":{\"sentenceIndex\":25,\"textOffset\":8}}",
                },
                children: ["行政機関"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "処分",
                    declarationID: "decl-sentence_5-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":26,\"textOffset\":9},\"end\":{\"sentenceIndex\":26,\"textOffset\":11}}",
                },
                children: ["処分"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "規則",
                    declarationID: "decl-sentence_4-text_48_50",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":26,\"textOffset\":46},\"end\":{\"sentenceIndex\":26,\"textOffset\":48}}",
                },
                children: ["規則"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "申請",
                    declarationID: "decl-sentence_7-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":27,\"textOffset\":5},\"end\":{\"sentenceIndex\":27,\"textOffset\":7}}",
                },
                children: ["申請"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "許認可等",
                    declarationID: "decl-sentence_8-text_45_49",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":27,\"textOffset\":15},\"end\":{\"sentenceIndex\":27,\"textOffset\":19}}",
                },
                children: ["許認可等"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "法令",
                    declarationID: "decl-sentence_3-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":27,\"textOffset\":29},\"end\":{\"sentenceIndex\":27,\"textOffset\":31}}",
                },
                children: ["法令"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "不利益処分",
                    declarationID: "decl-sentence_9-text_0_5",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":28,\"textOffset\":5},\"end\":{\"sentenceIndex\":28,\"textOffset\":10}}",
                },
                children: ["不利益処分"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "不利益処分",
                    declarationID: "decl-sentence_9-text_0_5",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":28,\"textOffset\":24},\"end\":{\"sentenceIndex\":28,\"textOffset\":29}}",
                },
                children: ["不利益処分"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "法令",
                    declarationID: "decl-sentence_3-text_0_2",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":28,\"textOffset\":39},\"end\":{\"sentenceIndex\":28,\"textOffset\":41}}",
                },
                children: ["法令"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "行政指導",
                    declarationID: "decl-sentence_20-text_0_4",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":29,\"textOffset\":38},\"end\":{\"sentenceIndex\":29,\"textOffset\":42}}",
                },
                children: ["行政指導"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "行政指導",
                    declarationID: "decl-sentence_20-text_0_4",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":29,\"textOffset\":56},\"end\":{\"sentenceIndex\":29,\"textOffset\":60}}",
                },
                children: ["行政指導"],
            },
        ];
        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        const varRefs = result.value.varRefs.sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(varRefs.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            varRefs.map(r => r.json(true)),
            expected,
        );

        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
第二条　この法律（第四条を除く。）において、次の各号に掲げる用語の意義は、当該各号に定めるところによる。
  八　命令等　内閣又は行政機関が定める次に掲げるものをいう。

第三条　次に掲げる命令等を定める行為については、適用しない。

第四条　次に掲げる命令等を定める行為については、適用しない。

第五条　次に掲げる命令等を定める行為については、適用しない。
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_1-text_0_3",
                    type: "Keyword",
                    name: "命令等",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":0},\"end\":{\"sentenceIndex\":4,\"textOffset\":0}},{\"start\":{\"sentenceIndex\":5,\"textOffset\":0},\"end\":{\"sentenceIndex\":6,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":1,\"textOffset\":0},\"end\":{\"sentenceIndex\":1,\"textOffset\":3}}",
                    value: "{\"isCandidate\":false,\"text\":\"内閣又は行政機関が定める次に掲げるもの\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":2,\"textOffset\":0},\"end\":{\"sentenceIndex\":2,\"textOffset\":19}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["命令等"],
                    },
                ],
            },
        ];

        const expected: JsonEL[] = [
            {
                tag: "____VarRef",
                attr: {
                    refName: "命令等",
                    declarationID: "decl-sentence_1-text_0_3",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":3,\"textOffset\":5},\"end\":{\"sentenceIndex\":3,\"textOffset\":8}}",
                },
                children: ["命令等"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "命令等",
                    declarationID: "decl-sentence_1-text_0_3",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":5,\"textOffset\":5},\"end\":{\"sentenceIndex\":5,\"textOffset\":8}}",
                },
                children: ["命令等"],
            },
        ]
          ;
        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        const varRefs = result.value.varRefs.sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(varRefs.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            varRefs.map(r => r.json(true)),
            expected,
        );

        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
電波法
（昭和二十五年法律第百三十一号）

      第一章　総則

第二条　この法律及びこの法律に基づく命令の規定の解釈に関しては、次の定義に従うものとする。
  五　「無線局」とは、無線設備及び無線設備の操作を行う者の総体をいう。但し、受信のみを目的とするものを含まない。

第四条の二　（略）
２　次章に定める技術基準に相当する技術基準として総務大臣が指定する技術基準に適合している無線設備を使用して実験等無線局（科学若しくは技術の発達のための実験、電波の利用の効率性に関する試験又は電波の利用の需要に関する調査に専用する無線局をいう。以下同じ。）（前条第三号の総務省令で定める無線局のうち、用途、周波数その他の条件を勘案して総務省令で定めるものであるものに限る。）を開設しようとする者は、総務省令で定めるところにより、次に掲げる事項を総務大臣に届け出ることができる。ただし、この項の規定による届出（第二号及び第三号に掲げる事項を同じくするものに限る。）をしたことがある者については、この限りでない。
  一～六　（略）
３　前項の規定による届出があつたときは、当該届出に係る同項の実験等無線局に使用される同項の無線設備は、適合表示無線設備でない場合であつても、前条第三号の規定の適用については、当該届出の日から同日以後百八十日を超えない範囲内で総務省令で定める期間を経過する日又は当該実験等無線局を廃止した日のいずれか早い日までの間に限り、適合表示無線設備とみなす。（略）
４～７　（略）

      附　則　抄

１６　令和四年三月三十一日までの間における前項の規定により読み替えて適用する第百三条の二第四項の規定の適用については、同項中「十二の四　大規模な自然災害が発生した場合においても、地上基幹放送又は移動受信用地上基幹放送の業務に用いられる電気通信設備の損壊又は故障により当該業務に著しい支障を及ぼさないようにするために行われる当該電気通信設備（当該電気通信設備と一体として設置される総務省令で定める附属設備並びに当該電気通信設備及び当該附属設備を設置するために必要な工作物を含む。）の整備（放送法第百十一条第一項の総務省令で定める技術基準又は同法第百二十一条第一項の総務省令で定める技術基準に適合させるために行われるものを除く。）のための補助金の交付」とあるのは、「<QuoteStruct><Item Num="12_4"><ItemTitle>十二の四</ItemTitle><ItemSentence><Sentence>大規模な自然災害が発生した場合においても、地上基幹放送又は移動受信用地上基幹放送の業務に用いられる電気通信設備の損壊又は故障により当該業務に著しい支障を及ぼさないようにするために行われる当該電気通信設備（当該電気通信設備と一体として設置される総務省令で定める附属設備並びに当該電気通信設備及び当該附属設備を設置するために必要な工作物を含む。）の整備（放送法第百十一条第一項の総務省令で定める技術基準又は同法第百二十一条第一項の総務省令で定める技術基準に適合させるために行われるものを除く。）のための補助金の交付</Sentence></ItemSentence></Item><Item Num="12_5"><ItemTitle>十二の五</ItemTitle><ItemSentence><Sentence>電波法及び電気通信事業法の一部を改正する法律（平成二十九年法律第二十七号）附則第一条第一号に掲げる規定の施行の日の前日（以下この号において「基準日」という。）において設置されているイに掲げる衛星基幹放送（放送法第二条第十三号の衛星基幹放送をいう。以下この号において同じ。）の受信を目的とする受信設備（基準日において第三章に定める技術基準に適合していないものを除き、増幅器及び配線並びに分配器、接続子その他の配線のために必要な器具に限る。）であつて、ロに掲げる衛星基幹放送の電波を受けるための空中線を接続した場合に当該技術基準に適合しないこととなるものについて、当該技術基準に適合させるために行われる改修のための補助金の交付その他の必要な援助</Sentence></ItemSentence><Subitem1 Num="1"><Subitem1Title>イ</Subitem1Title><Subitem1Sentence><Sentence>基準日において行われている衛星基幹放送であつて、基準日の翌日以後引き続き行われるもの（実験等無線局を用いて行われるものを除く。）</Sentence></Subitem1Sentence></Subitem1><Subitem1 Num="2"><Subitem1Title>ロ</Subitem1Title><Subitem1Sentence><Sentence>基準日の翌日以後にイに掲げる衛星基幹放送と同時に行われる衛星基幹放送であつて、イに掲げる衛星基幹放送に使用される電波と周波数が同一で、かつ、電界の回転の方向が反対である電波を使用して行われるもの</Sentence></Subitem1Sentence></Subitem1></Item></QuoteStruct>」とする。
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_1-text_1_4",
                    type: "Keyword",
                    name: "無線局",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":0},\"end\":{\"sentenceIndex\":11,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":1,\"textOffset\":1},\"end\":{\"sentenceIndex\":1,\"textOffset\":4}}",
                    value: "{\"isCandidate\":false,\"text\":\"無線設備及び無線設備の操作を行う者の総体\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":1,\"textOffset\":8},\"end\":{\"sentenceIndex\":1,\"textOffset\":28}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["無線局"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_4-text_51_57",
                    type: "Keyword",
                    name: "実験等無線局",
                    scope: "[{\"start\":{\"sentenceIndex\":4,\"textOffset\":124},\"end\":{\"sentenceIndex\":11,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":4,\"textOffset\":51},\"end\":{\"sentenceIndex\":4,\"textOffset\":57}}",
                    value: "{\"isCandidate\":true,\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":4,\"textOffset\":58},\"end\":{\"sentenceIndex\":4,\"textOffset\":124}}}",
                },
                children: ["実験等無線局"],
            },
        ]
          ;

        const expected: JsonEL[] = [
            {
                tag: "____VarRef",
                attr: {
                    refName: "無線局",
                    declarationID: "decl-sentence_1-text_1_4",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":4,\"textOffset\":112},\"end\":{\"sentenceIndex\":4,\"textOffset\":115}}",
                },
                children: ["無線局"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "無線局",
                    declarationID: "decl-sentence_1-text_1_4",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":4,\"textOffset\":140},\"end\":{\"sentenceIndex\":4,\"textOffset\":143}}",
                },
                children: ["無線局"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "実験等無線局",
                    declarationID: "decl-sentence_4-text_51_57",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":7,\"textOffset\":28},\"end\":{\"sentenceIndex\":7,\"textOffset\":34}}",
                },
                children: ["実験等無線局"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "実験等無線局",
                    declarationID: "decl-sentence_4-text_51_57",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":7,\"textOffset\":130},\"end\":{\"sentenceIndex\":7,\"textOffset\":136}}",
                },
                children: ["実験等無線局"],
            },
        ];


        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        const varRefs = result.value.varRefs.sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(varRefs.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            varRefs.map(r => r.json(true)),
            expected,
        );

        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });
});

describe("Test detectVariableReferences regression cases from actual law text", () => {

    it("detects a term referenced by a pointer and に規定する outside the term's normal scope", async () => {
        const xml = `\
<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<Law Era="Heisei" Lang="ja" LawType="Act" Num="57" Year="15">
  <LawNum>平成十五年法律第五十七号</LawNum>
  <LawBody>
    <LawTitle>個人情報の保護に関する法律</LawTitle>
    <MainProvision>
      <Article Num="30_2">
        <ArticleCaption>（個人情報に係る統計作成等の特例）</ArticleCaption>
        <ArticleTitle>第三十条の二</ArticleTitle>
        <Paragraph Num="4">
          <ParagraphNum>４</ParagraphNum>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">第一項の規定により取得された要配慮個人情報又はその全部若しくは一部を複製し、若しくは加工した生存する個人に関する情報（第六項に規定する提供統計作成等用個人情報等であるものを除く。以下「統計作成等用要配慮個人情報等」という。）を取り扱う個人情報取扱事業者は、第十八条の規定にかかわらず、法令に基づく場合及び人命の救助、災害の救援その他非常の事態への対応のため緊急の必要がある場合（以下この章において「法令に基づく場合等」という。）を除くほか、当該統計作成等用要配慮個人情報等を、次の各号に掲げる場合の区分に応じて、当該各号に定める行為を行うために必要な範囲を超えて取り扱ってはならない。</Sentence>
          </ParagraphSentence>
        </Paragraph>
        <Paragraph Num="6">
          <ParagraphNum>６</ParagraphNum>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">前項本文の規定により個人情報の提供を受けた第三者（個人情報取扱事業者である者に限る。以下この条及び第七十二条の三第五項第一号において「特例個人情報受領者」という。）は、前項第一号の個人情報保護委員会規則で定める方法により、当該個人情報又はその全部若しくは一部を複製し、若しくは加工した生存する個人に関する情報（以下「提供統計作成等用個人情報等」という。）を取り扱っている期間、同号に規定する事項（当該事項を次項本文の規定により変更した場合又は第八項の場合にあっては、変更後の当該事項）を継続して公表しなければならない。</Sentence>
          </ParagraphSentence>
        </Paragraph>
      </Article>
    </MainProvision>
  </LawBody>
</Law>
`;

        const result = await analyzeXML(xml);
        const refs = result.variableReferences.filter(ref => ref.attr.refName === "提供統計作成等用個人情報等");

        assert.lengthOf(refs.filter(ref => ref.refSentenceTextRange.start.sentenceIndex === 0), 1);
        assert.deepStrictEqual(refs[0].refSentenceTextRange, {
            start: { sentenceIndex: 0, textOffset: 67 },
            end: { sentenceIndex: 0, textOffset: 80 },
        });
    });

    it("detects variable references whose names are split by pointer markup", async () => {
        const xml = `\
<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<Law Era="Heisei" Lang="ja" LawType="Act" Num="57" Year="15">
  <LawNum>平成十五年法律第五十七号</LawNum>
  <LawBody>
    <LawTitle>個人情報の保護に関する法律</LawTitle>
    <MainProvision>
      <Article Num="148_3">
        <ArticleCaption>（課徴金納付命令）</ArticleCaption>
        <ArticleTitle>第百四十八条の三</ArticleTitle>
        <Paragraph Num="1">
          <ParagraphNum/>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">個人情報取扱事業者が、次に掲げる行為（以下この項において「違反行為」という。）をした場合（当該個人情報取扱事業者が、当該違反行為が行われた期間を通じて、当該違反行為を防止するための相当の注意を怠った者でないと認められる場合を除く。）において、代金、報酬、利用料、手数料その他名目のいかんを問わず、当該違反行為又は当該違反行為をやめることの対価として金銭その他の財産上の利益（以下この条において「金銭等」という。）を得たときは、委員会は、当該個人情報取扱事業者に対し、当該金銭等に相当する額として政令で定める方法により算定した額（次条において「第一項対価額」という。）に相当する額の課徴金を国庫に納付することを命じなければならない。ただし、当該違反行為に係る個人情報又は個人データ（第十六条第三項に規定する個人データをいう。第三号において同じ。）の本人の数が千人を超えないときその他個人の権利利益を害する程度が大きくない場合として政令で定めるときは、その納付を命ずることができない。</Sentence>
          </ParagraphSentence>
        </Paragraph>
        <Paragraph Num="2">
          <ParagraphNum>２</ParagraphNum>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">個人情報取扱事業者が、第二十条第一項の規定に違反して個人情報を取得し、当該個人情報を利用した場合（当該個人情報取扱事業者が、当該取得及び利用が行われた期間を通じて、当該取得及び利用を防止するための相当の注意を怠った者でないと認められる場合を除く。）において、当該利用又は当該利用をやめることの対価として金銭等を得たときは、委員会は、当該個人情報取扱事業者に対し、当該金銭等に相当する額として政令で定める方法により算定した額（次条において「第二項対価額」という。）に相当する額の課徴金を国庫に納付することを命じなければならない。ただし、当該利用に係る個人情報の本人の数が千人を超えないときその他個人の権利利益を害する程度が大きくない場合として政令で定めるときは、その納付を命ずることができない。</Sentence>
          </ParagraphSentence>
        </Paragraph>
      </Article>
      <Article Num="148_4">
        <ArticleCaption>（課徴金の計算の基礎となるべき事実の推計）</ArticleCaption>
        <ArticleTitle>第百四十八条の四</ArticleTitle>
        <Paragraph Num="1">
          <ParagraphNum/>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">前条各項の規定による命令（以下「課徴金納付命令」という。）をする場合において、当該個人情報取扱事業者が当該課徴金納付命令に係る課徴金の計算の基礎となるべき事実について第百四十六条第一項の規定による報告又は資料の提出の要求に応じなかったときは、委員会は、当該事実の報告又は資料の提出が行われず課徴金の計算の基礎となるべき事実を把握することができない期間における第一項対価額又は第二項対価額を、当該個人情報取扱事業者若しくはこれと取引を行う他の事業者又は当該課徴金納付命令に係る課徴金対象行為（前条第一項に規定する違反行為又は同条第二項に規定する取得及び利用をいう。以下同じ。）に係る事業と同種の事業を行う他の事業者若しくはこれと取引を行う他の事業者から入手した資料その他の資料を用いて、個人情報保護委員会規則で定める合理的な方法により推計して、課徴金納付命令をすることができる。</Sentence>
          </ParagraphSentence>
        </Paragraph>
      </Article>
    </MainProvision>
  </LawBody>
</Law>
`;

        const result = await analyzeXML(xml);

        assert.lengthOf(result.variableReferences.filter(ref => ref.attr.refName === "第一項対価額"), 1);
        assert.lengthOf(result.variableReferences.filter(ref => ref.attr.refName === "第二項対価額"), 1);
    });

    it("locates a pointer prepended by a law-title alias that refers to another law-title reference", async () => {
        const xml = `\
<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<Law Era="Heisei" Lang="ja" LawType="MinisterialOrdinance" Num="20" Year="23">
  <LawNum>平成二十三年財務省令第二十号</LawNum>
  <LawBody>
    <LawTitle>東日本大震災の被災者等に係る国税関係法律の臨時特例に関する法律施行規則</LawTitle>
    <EnactStatement>東日本大震災の被災者等に係る国税関係法律の臨時特例に関する法律（平成二十三年法律第二十九号）の規定に基づき、並びに同法を実施するため、東日本大震災の被災者等に係る国税関係法律の臨時特例に関する法律施行規則を次のように定める。</EnactStatement>
    <MainProvision>
      <Article Num="1">
        <ArticleCaption>（定義）</ArticleCaption>
        <ArticleTitle>第一条</ArticleTitle>
        <Paragraph Num="1">
          <ParagraphNum/>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">この省令において、「東日本大震災」とは、東日本大震災の被災者等に係る国税関係法律の臨時特例に関する法律（以下「法」という。）第二条第一項に規定する東日本大震災をいう。</Sentence>
          </ParagraphSentence>
        </Paragraph>
        <Paragraph Num="2">
          <ParagraphNum>２</ParagraphNum>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">次章において「居住者」、「確定申告書」、「減価償却資産」又は「国内」とは、それぞれ法第二条第二項第一号、第二号、第八号又は第九号に規定する居住者、確定申告書、減価償却資産又は国内をいう。</Sentence>
          </ParagraphSentence>
        </Paragraph>
        <Paragraph Num="3">
          <ParagraphNum>３</ParagraphNum>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">第三章において「人格のない社団等」、「法人課税信託」、「減価償却資産」、「分割法人」又は「現物出資法人」とは、それぞれ法第二条第三項第一号、第二号、第十号、第二十四号又は第二十五号に規定する人格のない社団等、法人課税信託、減価償却資産、分割法人又は現物出資法人をいう。</Sentence>
          </ParagraphSentence>
        </Paragraph>
      </Article>
    </MainProvision>
  </LawBody>
</Law>
`;

        const result = await analyzeXML(xml);
        const pointerEnv = [...result.pointerEnvByEL.values()].find(pointerEnv => (
            pointerEnv.sentenceEnv.text.includes("法第二条第二項第一号")
            && pointerEnv.pointer.text() === "第二条第二項第一号"
        ));

        assert.exists(pointerEnv);
        assert.strictEqual(pointerEnv?.located?.type, "external");
        assert.strictEqual(pointerEnv?.located?.type === "external" && pointerEnv.located.lawRef.attr.lawNum, "平成二十三年法律第二十九号");

        const corporationTaxTrustSentence = result.sentenceEnvs.find(sentenceEnv => (
            sentenceEnv.text.includes("法人課税信託")
        ));
        assert.exists(corporationTaxTrustSentence);
        const lawRefsInCorporationTaxTrustSentence = result.variableReferences.filter(ref => (
            ref.attr.refName === "法"
            && ref.refSentenceTextRange.start.sentenceIndex === corporationTaxTrustSentence?.index
        ));
        assert.lengthOf(lawRefsInCorporationTaxTrustSentence, 1);
        const [lawRef] = lawRefsInCorporationTaxTrustSentence;
        assert.strictEqual(
            corporationTaxTrustSentence?.text.slice(
                lawRef.refSentenceTextRange.start.textOffset,
                lawRef.refSentenceTextRange.start.textOffset + 4,
            ),
            "法第二条",
        );
    });

    it("detects a one-character short name right after その他 or 当該", async () => {
        const xml = `\
<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<Law Era="Heisei" Lang="ja" LawType="MinisterialOrdinance" Num="5" Year="8">
  <LawNum>平成八年大蔵省令第五号</LawNum>
  <LawBody>
    <LawTitle>保険業法施行規則</LawTitle>
    <MainProvision>
      <Article Num="1">
        <ArticleCaption>（定義）</ArticleCaption>
        <ArticleTitle>第一条</ArticleTitle>
        <Paragraph Num="1">
          <ParagraphNum/>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">この府令において、「保険業」、「保険会社」（略）又は「手続実施基本契約」とは、それぞれ保険業法（平成七年法律第百五号。以下「法」という。）第二条に規定する保険業、保険会社（略）又は手続実施基本契約をいう。</Sentence>
          </ParagraphSentence>
        </Paragraph>
      </Article>
      <Article Num="6">
        <ArticleCaption>（免許申請書の添付書類）</ArticleCaption>
        <ArticleTitle>第六条</ArticleTitle>
        <Paragraph Num="1">
          <ParagraphNum/>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">法第四条第二項に規定する内閣府令で定める書類は、次に掲げる書類とする。</Sentence>
          </ParagraphSentence>
          <Item Num="13">
            <ItemTitle>十三</ItemTitle>
            <ItemSentence>
              <Sentence Num="1" WritingMode="vertical">その他法第五条第一項の規定による審査をするため参考となるべき事項を記載した書類</Sentence>
            </ItemSentence>
          </Item>
        </Paragraph>
      </Article>
      <Article Num="45_18">
        <ArticleCaption>（共同して組織変更株式移転をする株式会社の事前開示事項）</ArticleCaption>
        <ArticleTitle>第四十五条の十八</ArticleTitle>
        <Paragraph Num="1">
          <ParagraphNum/>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">法第九十六条の九第五項において読み替えて準用する会社法第八百三条第一項（新設合併契約等に関する書面等の備置き及び閲覧等）に規定する内閣府令で定める事項は、次に掲げる事項とする。</Sentence>
          </ParagraphSentence>
          <Item Num="2">
            <ItemTitle>二</ItemTitle>
            <ItemSentence>
              <Sentence Num="1" WritingMode="vertical">法第九十六条の九第一項第九号の株式会社の全部又は一部が会社法第八百八条第三項第三号（新株予約権買取請求）に定める新株予約権を発行している場合には、同法第七百七十三条第一項第九号及び第十号に掲げる事項についての定めの相当性に関する事項（当該新株予約権に係る事項に限る。）</Sentence>
            </ItemSentence>
          </Item>
          <Item Num="4">
            <ItemTitle>四</ItemTitle>
            <ItemSentence>
              <Sentence Num="1" WritingMode="vertical">当該法第九十六条の九第一項第九号の株式会社についての次に掲げる事項</Sentence>
            </ItemSentence>
          </Item>
        </Paragraph>
      </Article>
      <Article Num="47">
        <ArticleCaption>（資産の運用方法の制限）</ArticleCaption>
        <ArticleTitle>第四十七条</ArticleTitle>
        <Paragraph Num="1">
          <ParagraphNum/>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">法第九十七条第二項に規定する内閣府令で定める方法は、次に掲げる方法とする。</Sentence>
          </ParagraphSentence>
        </Paragraph>
      </Article>
    </MainProvision>
  </LawBody>
</Law>
`;

        const result = await analyzeXML(xml);

        const getSentenceEnv = (head: string) => {
            const sentenceEnv = result.sentenceEnvs.find(sentenceEnv => sentenceEnv.text.startsWith(head));
            assert.exists(sentenceEnv, head);
            return sentenceEnv as NonNullable<typeof sentenceEnv>;
        };
        // Texts that begin at the "法" VarRefs in the sentence.
        const getShortNameRefTexts = (sentenceEnv: ReturnType<typeof getSentenceEnv>) => (
            result.variableReferences
                .filter(ref => (
                    ref.attr.refName === "法"
                    && ref.refSentenceTextRange.start.sentenceIndex === sentenceEnv.index
                ))
                .map(ref => sentenceEnv.text.slice(
                    ref.refSentenceTextRange.start.textOffset,
                    ref.refSentenceTextRange.start.textOffset + 4,
                ))
        );
        const assertLocatedToInsuranceBusinessAct = (sentenceEnv: ReturnType<typeof getSentenceEnv>, pointerText: string) => {
            const pointerEnv = [...result.pointerEnvByEL.values()].find(pointerEnv => (
                pointerEnv.sentenceEnv.index === sentenceEnv.index
                && pointerEnv.pointer.text() === pointerText
            ));
            assert.exists(pointerEnv, pointerText);
            assert.strictEqual(pointerEnv?.located?.type, "external", pointerText);
            assert.strictEqual(pointerEnv?.located?.type === "external" && pointerEnv.located.lawRef.attr.lawNum, "平成七年法律第百五号", pointerText);
        };

        // "その他法第五条第一項": without the short name, "第五条第一項" would be located to this ordinance itself.
        const sonotaSentence = getSentenceEnv("その他法第五条第一項");
        assert.deepStrictEqual(getShortNameRefTexts(sonotaSentence), ["法第五条"]);
        assertLocatedToInsuranceBusinessAct(sonotaSentence, "第五条第一項");

        // "当該" modifies the whole following phrase "法第九十六条の九第一項第九号の株式会社".
        const tougaiSentence = getSentenceEnv("当該法第九十六条の九第一項第九号");
        assert.deepStrictEqual(getShortNameRefTexts(tougaiSentence), ["法第九十"]);
        assertLocatedToInsuranceBusinessAct(tougaiSentence, "第九十六条の九第一項第九号");

        // "法" in "同法" is not the short name.
        const douhouSentence = getSentenceEnv("法第九十六条の九第一項第九号の株式会社の全部又は一部が");
        assert.deepStrictEqual(getShortNameRefTexts(douhouSentence), ["法第九十"]);

        // "法" in "方法" is not the short name.
        const houhouSentence = getSentenceEnv("法第九十七条第二項に規定する内閣府令で定める方法");
        assert.deepStrictEqual(getShortNameRefTexts(houhouSentence), ["法第九十"]);
    });

    it("detects a one-character short name right after その他 not followed by a pointer", async () => {
        const xml = `\
<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<Law Era="Heisei" Lang="ja" LawType="MinisterialOrdinance" Num="31" Year="27">
  <LawNum>平成二十七年法務省令第三十一号</LawNum>
  <LawBody>
    <LawTitle>少年鑑別所法施行規則</LawTitle>
    <MainProvision>
      <Article Num="1">
        <ArticleCaption>（趣旨）</ArticleCaption>
        <ArticleTitle>第一条</ArticleTitle>
        <Paragraph Num="1">
          <ParagraphNum/>
          <ParagraphSentence>
            <Sentence Num="1" WritingMode="vertical">この規則は、少年鑑別所法（平成二十六年法律第五十九号。以下「法」という。）の規定による委任に基づく事項その他法の施行に必要な事項を定めるものとする。</Sentence>
          </ParagraphSentence>
        </Paragraph>
      </Article>
    </MainProvision>
  </LawBody>
</Law>
`;

        const result = await analyzeXML(xml);

        const refs = result.variableReferences.filter(ref => ref.attr.refName === "法");
        assert.lengthOf(refs, 1);
        const sentenceEnv = result.sentenceEnvs[refs[0].refSentenceTextRange.start.sentenceIndex];
        assert.strictEqual(
            sentenceEnv.text.slice(
                refs[0].refSentenceTextRange.start.textOffset - 3,
                refs[0].refSentenceTextRange.end.textOffset + 3,
            ),
            "その他法の施行",
        );
    });
});

describe("Test detectVariableReferences and PointerRanges with lawNum", () => {

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
第二条　法律の規定に基づき内閣に置かれる機関若しくは内閣の所轄の下に置かれる機関、宮内庁、内閣府設置法（平成十一年法律第八十九号）第四十九条第一項若しくは第二項に規定する機関、国家行政組織法（昭和二十三年法律第百二十号）第三条第二項に規定する機関、会計検査院若しくはこれらに置かれる機関又はこれらの機関の職員であって法律上独立に権限を行使することを認められた職員
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_0-text_41_47",
                    type: "LawTitle",
                    name: "内閣府設置法",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":60},\"end\":{\"sentenceIndex\":1,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":0,\"textOffset\":41},\"end\":{\"sentenceIndex\":0,\"textOffset\":47}}",
                    value: "{\"isCandidate\":false,\"text\":\"平成十一年法律第八十九号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":0,\"textOffset\":48},\"end\":{\"sentenceIndex\":0,\"textOffset\":60}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["内閣府設置法"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_0-text_84_91",
                    type: "LawTitle",
                    name: "国家行政組織法",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":105},\"end\":{\"sentenceIndex\":1,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":0,\"textOffset\":84},\"end\":{\"sentenceIndex\":0,\"textOffset\":91}}",
                    value: "{\"isCandidate\":false,\"text\":\"昭和二十三年法律第百二十号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":0,\"textOffset\":92},\"end\":{\"sentenceIndex\":0,\"textOffset\":105}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["国家行政組織法"],
                    },
                ],
            },
        ];

        const expectedPointerEnvsList: object[] = [
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第四十九条",
                                num: "49",
                                targetScope: "external",
                                targetPath: "Article=49",
                                targetLawNum: "平成十一年法律第八十九号",
                                targetTextFragments: "[\"第四十九条\"]",
                                targetSuggestedLawTitle: "内閣府設置法",
                            },
                            children: ["第四十九条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第一項",
                                num: "1",
                                targetScope: "external",
                                targetPath: "Article=49/Paragraph=1",
                                targetLawNum: "平成十一年法律第八十九号",
                                targetTextFragments: "[\"第四十九条\",\"第一項\"]",
                                targetSuggestedLawTitle: "内閣府設置法",
                            },
                            children: ["第一項"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "内閣府設置法",
                        lawNum: "平成十一年法律第八十九号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: ["第二項"],
                seriesPrev: null,
                seriesNext: "第二項",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第二項",
                                num: "2",
                                targetScope: "external",
                                targetPath: "Article=49/Paragraph=2",
                                targetLawNum: "平成十一年法律第八十九号",
                                targetTextFragments: "[\"第四十九条\",\"第二項\"]",
                                targetSuggestedLawTitle: "内閣府設置法",
                            },
                            children: ["第二項"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "内閣府設置法",
                        lawNum: "平成十一年法律第八十九号",
                    },
                    fqPrefixFragments: ["第四十九条"],
                    skipSameCount: 0,
                },
                namingParent: "第四十九条第一項",
                namingChildren: [],
                seriesPrev: "第四十九条第一項",
                seriesNext: "第三条第二項",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第三条",
                                num: "3",
                                targetScope: "external",
                                targetPath: "Article=3",
                                targetLawNum: "昭和二十三年法律第百二十号",
                                targetTextFragments: "[\"第三条\"]",
                                targetSuggestedLawTitle: "国家行政組織法",
                            },
                            children: ["第三条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第二項",
                                num: "2",
                                targetScope: "external",
                                targetPath: "Article=3/Paragraph=2",
                                targetLawNum: "昭和二十三年法律第百二十号",
                                targetTextFragments: "[\"第三条\",\"第二項\"]",
                                targetSuggestedLawTitle: "国家行政組織法",
                            },
                            children: ["第二項"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "国家行政組織法",
                        lawNum: "昭和二十三年法律第百二十号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "第二項",
                seriesNext: null,
            },
        ];


        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        // console.log(JSON.stringify([...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()), null, 2));
        assert.deepStrictEqual(
            [...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()),
            expectedPointerEnvsList,
        );


        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
第二条　公務員（国家公務員法（昭和二十二年法律第百二十号）第二条第一項に規定する国家公務員及び地方公務員法（昭和二十五年法律第二百六十一号）第三条第一項に規定する地方公務員をいう。以下同じ。）又は公務員であった者に対してその職務又は身分に関してされる処分及び行政指導
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_0-text_0_3",
                    type: "Keyword",
                    name: "公務員",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":91},\"end\":{\"sentenceIndex\":1,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":0,\"textOffset\":0},\"end\":{\"sentenceIndex\":0,\"textOffset\":3}}",
                    value: "{\"isCandidate\":true,\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":0,\"textOffset\":4},\"end\":{\"sentenceIndex\":0,\"textOffset\":91}}}",
                },
                children: ["公務員"],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_0-text_4_10",
                    type: "LawTitle",
                    name: "国家公務員法",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":24},\"end\":{\"sentenceIndex\":1,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":0,\"textOffset\":4},\"end\":{\"sentenceIndex\":0,\"textOffset\":10}}",
                    value: "{\"isCandidate\":false,\"text\":\"昭和二十二年法律第百二十号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":0,\"textOffset\":11},\"end\":{\"sentenceIndex\":0,\"textOffset\":24}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["国家公務員法"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_0-text_43_49",
                    type: "LawTitle",
                    name: "地方公務員法",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":65},\"end\":{\"sentenceIndex\":1,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":0,\"textOffset\":43},\"end\":{\"sentenceIndex\":0,\"textOffset\":49}}",
                    value: "{\"isCandidate\":false,\"text\":\"昭和二十五年法律第二百六十一号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":0,\"textOffset\":50},\"end\":{\"sentenceIndex\":0,\"textOffset\":65}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["地方公務員法"],
                    },
                ],
            },
        ];

        const expectedPointerEnvsList: object[] = [
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第二条",
                                num: "2",
                                targetScope: "external",
                                targetPath: "Article=2",
                                targetLawNum: "昭和二十二年法律第百二十号",
                                targetTextFragments: "[\"第二条\"]",
                                targetSuggestedLawTitle: "国家公務員法",
                            },
                            children: ["第二条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第一項",
                                num: "1",
                                targetScope: "external",
                                targetPath: "Article=2/Paragraph=1",
                                targetLawNum: "昭和二十二年法律第百二十号",
                                targetTextFragments: "[\"第二条\",\"第一項\"]",
                                targetSuggestedLawTitle: "国家公務員法",
                            },
                            children: ["第一項"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "国家公務員法",
                        lawNum: "昭和二十二年法律第百二十号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: "第三条第一項",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第三条",
                                num: "3",
                                targetScope: "external",
                                targetPath: "Article=3",
                                targetLawNum: "昭和二十五年法律第二百六十一号",
                                targetTextFragments: "[\"第三条\"]",
                                targetSuggestedLawTitle: "地方公務員法",
                            },
                            children: ["第三条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第一項",
                                num: "1",
                                targetScope: "external",
                                targetPath: "Article=3/Paragraph=1",
                                targetLawNum: "昭和二十五年法律第二百六十一号",
                                targetTextFragments: "[\"第三条\",\"第一項\"]",
                                targetSuggestedLawTitle: "地方公務員法",
                            },
                            children: ["第一項"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "地方公務員法",
                        lawNum: "昭和二十五年法律第二百六十一号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "第二条第一項",
                seriesNext: null,
            },
        ];


        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        // console.log(JSON.stringify([...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()), null, 2));
        assert.deepStrictEqual(
            [...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()),
            expectedPointerEnvsList,
        );


        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
  （国の機関等に対する処分等の適用除外）
第四条　「参照先」
２・３　
４　（略）
  一～五　（略）
  六　国の機関相互間の関係について定める命令等並びに地方自治法（昭和二十二年法律第六十七号）第二編第十一章に規定する国と普通地方公共団体との関係及び普通地方公共団体相互間の関係その他の国と地方公共団体との関係及び地方公共団体相互間の関係について定める命令等（第一項の規定によりこの法律の規定を適用しないこととされる処分に係る命令等を含む。）
  七　（略）
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_3-text_23_28",
                    type: "LawTitle",
                    name: "地方自治法",
                    scope: "[{\"start\":{\"sentenceIndex\":3,\"textOffset\":42},\"end\":{\"sentenceIndex\":5,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":3,\"textOffset\":23},\"end\":{\"sentenceIndex\":3,\"textOffset\":28}}",
                    value: "{\"isCandidate\":false,\"text\":\"昭和二十二年法律第六十七号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":3,\"textOffset\":29},\"end\":{\"sentenceIndex\":3,\"textOffset\":42}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["地方自治法"],
                    },
                ],
            },
        ];

        const expectedPointerEnvsList: object[] = [
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Part",
                                name: "第二編",
                                num: "2",
                                targetScope: "external",
                                targetPath: "Part=2",
                                targetLawNum: "昭和二十二年法律第六十七号",
                                targetTextFragments: "[\"第二編\"]",
                                targetSuggestedLawTitle: "地方自治法",
                            },
                            children: ["第二編"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Chapter",
                                name: "第十一章",
                                num: "11",
                                targetScope: "external",
                                targetPath: "Part=2/Chapter=11",
                                targetLawNum: "昭和二十二年法律第六十七号",
                                targetTextFragments: "[\"第二編\",\"第十一章\"]",
                                targetSuggestedLawTitle: "地方自治法",
                            },
                            children: ["第十一章"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "地方自治法",
                        lawNum: "昭和二十二年法律第六十七号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: "第一項",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第一項",
                                num: "1",
                                targetScope: "internal",
                                targetTextFragments: "[\"第四条\",\"第一項\"]",
                                targetPath: "Article=4/Paragraph=1",
                                targetContainerID: "container-Law-MainProvision[1]-Article[1][num=4]-Paragraph[1][num=1]",
                            },
                            children: ["第一項"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "第一項",
                            containers: ["container-Law-MainProvision[1]-Article[1][num=4]-Paragraph[1][num=1]"],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "第二編第十一章",
                seriesNext: "この法律",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "HERE",
                                targetType: "Law",
                                name: "この法律",
                                targetScope: "internal",
                                targetTextFragments: "[]",
                                targetPath: "",
                                targetContainerID: "container-Law",
                            },
                            children: ["この法律"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "この法律",
                            containers: ["container-Law"],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "第一項",
                seriesNext: null,
            },
        ];

        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        // console.log(JSON.stringify([...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()), null, 2));
        assert.deepStrictEqual(
            [...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()),
            expectedPointerEnvsList,
        );


        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
  （適用除外）
第三条　（略）
  一～九　（略）
  十　外国人の出入国、出入国管理及び難民認定法（昭和二十六年政令第三百十九号）第六十一条の二第一項に規定する難民の認定、同条第二項に規定する補完的保護対象者の認定又は帰化に関する処分及び行政指導
  十一～十六　（略）
２・３　（略）
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_2-text_8_20",
                    type: "LawTitle",
                    name: "出入国管理及び難民認定法",
                    scope: "[{\"start\":{\"sentenceIndex\":2,\"textOffset\":35},\"end\":{\"sentenceIndex\":5,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":2,\"textOffset\":8},\"end\":{\"sentenceIndex\":2,\"textOffset\":20}}",
                    value: "{\"isCandidate\":false,\"text\":\"昭和二十六年政令第三百十九号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":2,\"textOffset\":21},\"end\":{\"sentenceIndex\":2,\"textOffset\":35}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["出入国管理及び難民認定法"],
                    },
                ],
            },
        ];

        const expectedPointerEnvsList: object[] = [
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第六十一条の二",
                                num: "61_2",
                                targetScope: "external",
                                targetPath: "Article=61_2",
                                targetLawNum: "昭和二十六年政令第三百十九号",
                                targetTextFragments: "[\"第六十一条の二\"]",
                                targetSuggestedLawTitle: "出入国管理及び難民認定法",
                            },
                            children: ["第六十一条の二"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第一項",
                                num: "1",
                                targetScope: "external",
                                targetPath: "Article=61_2/Paragraph=1",
                                targetLawNum: "昭和二十六年政令第三百十九号",
                                targetTextFragments: "[\"第六十一条の二\",\"第一項\"]",
                                targetSuggestedLawTitle: "出入国管理及び難民認定法",
                            },
                            children: ["第一項"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "出入国管理及び難民認定法",
                        lawNum: "昭和二十六年政令第三百十九号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: "同条第二項",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "SAME",
                                targetType: "Article",
                                name: "同条",
                                targetScope: "external",
                                targetPath: "Article=61_2",
                                targetLawNum: "昭和二十六年政令第三百十九号",
                                targetTextFragments: "[\"第六十一条の二\"]",
                                targetSuggestedLawTitle: "出入国管理及び難民認定法",
                            },
                            children: ["同条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第二項",
                                num: "2",
                                targetScope: "external",
                                targetPath: "Article=61_2/Paragraph=2",
                                targetLawNum: "昭和二十六年政令第三百十九号",
                                targetTextFragments: "[\"第六十一条の二\",\"第二項\"]",
                                targetSuggestedLawTitle: "出入国管理及び難民認定法",
                            },
                            children: ["第二項"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "出入国管理及び難民認定法",
                        lawNum: "昭和二十六年政令第三百十九号",
                    },
                    fqPrefixFragments: ["第六十一条の二"],
                    skipSameCount: 1,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "第六十一条の二第一項",
                seriesNext: null,
            },
        ];

        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        // console.log(JSON.stringify([...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()), null, 2));
        assert.deepStrictEqual(
            [...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()),
            expectedPointerEnvsList,
        );


        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
  （申請の審査）
第七条　（略）
２　（略）
  一　（略）
  二　（略）
  三　（略）
  四　（略）
  五　他人の地上基幹放送の業務の用に供する無線局のうち、地上基幹放送の業務を行うことについて放送法（昭和二十五年法律第百三十二号）第九十三条第一項の規定により認定を受けようとする者の当該業務に用いられる無線局にあつては、当該認定を受けようとする者が同項各号（第四号を除く。）に掲げる要件のいずれにも該当すること。
  六　（略）
  七　（略）
  八　（略）
３～６　（略）
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_6-text_43_46",
                    type: "LawTitle",
                    name: "放送法",
                    scope: "[{\"start\":{\"sentenceIndex\":6,\"textOffset\":61},\"end\":{\"sentenceIndex\":11,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":6,\"textOffset\":43},\"end\":{\"sentenceIndex\":6,\"textOffset\":46}}",
                    value: "{\"isCandidate\":false,\"text\":\"昭和二十五年法律第百三十二号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":6,\"textOffset\":47},\"end\":{\"sentenceIndex\":6,\"textOffset\":61}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["放送法"],
                    },
                ],
            },
        ];

        const expectedPointerEnvsList: object[] = [
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第九十三条",
                                num: "93",
                                targetScope: "external",
                                targetPath: "Article=93",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第九十三条\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["第九十三条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第一項",
                                num: "1",
                                targetScope: "external",
                                targetPath: "Article=93/Paragraph=1",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第九十三条\",\"第一項\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["第一項"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "放送法",
                        lawNum: "昭和二十五年法律第百三十二号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: "同項各号",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "SAME",
                                targetType: "Paragraph",
                                name: "同項",
                                targetScope: "external",
                                targetPath: "Article=93/Paragraph=1",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第九十三条\",\"第一項\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["同項"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "EACH",
                                targetType: "Item",
                                name: "各号",
                                targetScope: "external",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第九十三条\",\"第一項\",\"各号\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["各号"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "放送法",
                        lawNum: "昭和二十五年法律第百三十二号",
                    },
                    fqPrefixFragments: [
                        "第九十三条",
                        "第一項",
                    ],
                    skipSameCount: 1,
                },
                namingParent: null,
                namingChildren: ["第四号"],
                seriesPrev: "第九十三条第一項",
                seriesNext: "第四号",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Item",
                                name: "第四号",
                                num: "4",
                                targetScope: "external",
                                targetPath: "Article=93/Paragraph=1/Item=4",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第九十三条\",\"第一項\",\"第四号\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["第四号"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "放送法",
                        lawNum: "昭和二十五年法律第百三十二号",
                    },
                    fqPrefixFragments: [
                        "第九十三条",
                        "第一項",
                    ],
                    skipSameCount: 0,
                },
                namingParent: "同項各号",
                namingChildren: [],
                seriesPrev: "同項各号",
                seriesNext: null,
            },
        ];

        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        // console.log(JSON.stringify([...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()), null, 2));
        assert.deepStrictEqual(
            [...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()),
            expectedPointerEnvsList,
        );


        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
  （この法律の目的及び効力）
第一条　（略）
②　この法律は、もつぱら日本国憲法第七十三条にいう官吏に関する事務を掌理する基準を定めるものである。
③～⑤　（略）
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [];

        const expectedPointerEnvsList: object[] = [
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "HERE",
                                targetType: "Law",
                                name: "この法律",
                                targetScope: "internal",
                                targetTextFragments: "[]",
                                targetPath: "",
                                targetContainerID: "container-Law",
                            },
                            children: ["この法律"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "この法律",
                            containers: ["container-Law"],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: "第七十三条",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第七十三条",
                                num: "73",
                                targetScope: "external",
                                targetPath: "Article=73",
                                targetLawNum: "昭和二十一年憲法",
                                targetTextFragments: "[\"第七十三条\"]",
                                targetSuggestedLawTitle: "日本国憲法",
                            },
                            children: ["第七十三条"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "日本国憲法",
                        lawNum: "昭和二十一年憲法",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "この法律",
                seriesNext: null,
            },
        ];

        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        // console.log(JSON.stringify([...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()), null, 2));
        assert.deepStrictEqual(
            [...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()),
            expectedPointerEnvsList,
        );


        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
  （欠格事由）
第五条　（略）
２　（略）
３　次の各号のいずれかに該当する者には、無線局の免許を与えないことができる。
  一　（略）又は放送法（昭和二十五年法律第百三十二号）に規定する（略）
  二～四　（略）
４　公衆によつて直接受信されることを目的とする無線通信の送信（略）であつて、第二十六条第二項第五号イに掲げる周波数（略）の電波を使用するもの（略）をする無線局（受信障害対策中継放送、衛星基幹放送（放送法第二条第十三号に規定する衛星基幹放送をいう。（略）第八十条の二において同じ。）及び移動受信用地上基幹放送（同法第二条第十四号に規定する移動受信用地上基幹放送をいう。（略））をする無線局を除く。）については、第一項及び前項の規定にかかわらず、次の各号（コミュニティ放送（同法第九十三条第一項第七号に規定するコミュニティ放送をいう。（略））をする無線局にあつては、（略））のいずれかに該当する者には、無線局の免許を与えない。
  一～四　（略）
５・６　（略）
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_3-text_5_8",
                    type: "LawTitle",
                    name: "放送法",
                    scope: "[{\"start\":{\"sentenceIndex\":3,\"textOffset\":23},\"end\":{\"sentenceIndex\":8,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":3,\"textOffset\":5},\"end\":{\"sentenceIndex\":3,\"textOffset\":8}}",
                    value: "{\"isCandidate\":false,\"text\":\"昭和二十五年法律第百三十二号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":3,\"textOffset\":9},\"end\":{\"sentenceIndex\":3,\"textOffset\":23}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["放送法"],
                    },
                ],
            },
        ];

        const expectedPointerEnvsList: object[] = [
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第二十六条",
                                num: "26",
                            },
                            children: ["第二十六条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第二項",
                                num: "2",
                            },
                            children: ["第二項"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Item",
                                name: "第五号",
                                num: "5",
                            },
                            children: ["第五号"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "SUBITEM",
                                name: "イ",
                                num: "1",
                            },
                            children: ["イ"],
                        },
                    ],
                },
                located: null,
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: "第二条第十三号",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第二条",
                                num: "2",
                                targetScope: "external",
                                targetPath: "Article=2",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第二条\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["第二条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Item",
                                name: "第十三号",
                                num: "13",
                                targetScope: "external",
                                targetPath: "Article=2/Item=13",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第二条\",\"第十三号\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["第十三号"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "放送法",
                        lawNum: "昭和二十五年法律第百三十二号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "第二十六条第二項第五号イ",
                seriesNext: "第八十条の二",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第八十条の二",
                                num: "80_2",
                            },
                            children: ["第八十条の二"],
                        },
                    ],
                },
                located: null,
                namingParent: null,
                namingChildren: [],
                seriesPrev: "第二条第十三号",
                seriesNext: "同法第二条第十四号",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "SAME",
                                targetType: "Law",
                                name: "同法",
                                targetLawKind: "法",
                                targetScope: "external",
                                targetPath: "",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["同法"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第二条",
                                num: "2",
                                targetScope: "external",
                                targetPath: "Article=2",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第二条\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["第二条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Item",
                                name: "第十四号",
                                num: "14",
                                targetScope: "external",
                                targetPath: "Article=2/Item=14",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第二条\",\"第十四号\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["第十四号"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "放送法",
                        lawNum: "昭和二十五年法律第百三十二号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 1,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "第八十条の二",
                seriesNext: "第一項",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第一項",
                                num: "1",
                                targetScope: "internal",
                                targetTextFragments: "[\"第五条\",\"第一項\"]",
                                targetPath: "Article=5/Paragraph=1",
                                targetContainerID: "container-Law-MainProvision[1]-Article[1][num=5]-Paragraph[1][num=1]",
                            },
                            children: ["第一項"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "第一項",
                            containers: ["container-Law-MainProvision[1]-Article[1][num=5]-Paragraph[1][num=1]"],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: ["前項"],
                seriesPrev: "同法第二条第十四号",
                seriesNext: "前項",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "PREV",
                                targetType: "Paragraph",
                                name: "前項",
                                targetScope: "internal",
                                targetTextFragments: "[\"第五条\",\"第三項\"]",
                                targetPath: "Article=5/Paragraph=3",
                                targetContainerID: "container-Law-MainProvision[1]-Article[1][num=5]-Paragraph[3][num=3]",
                            },
                            children: ["前項"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "前項",
                            containers: ["container-Law-MainProvision[1]-Article[1][num=5]-Paragraph[3][num=3]"],
                        },
                    ],
                },
                namingParent: "第一項",
                namingChildren: [],
                seriesPrev: "第一項",
                seriesNext: "同法第九十三条第一項第七号",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "SAME",
                                targetType: "Law",
                                name: "同法",
                                targetLawKind: "法",
                                targetScope: "external",
                                targetPath: "",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["同法"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第九十三条",
                                num: "93",
                                targetScope: "external",
                                targetPath: "Article=93",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第九十三条\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["第九十三条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第一項",
                                num: "1",
                                targetScope: "external",
                                targetPath: "Article=93/Paragraph=1",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第九十三条\",\"第一項\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["第一項"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Item",
                                name: "第七号",
                                num: "7",
                                targetScope: "external",
                                targetPath: "Article=93/Paragraph=1/Item=7",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第九十三条\",\"第一項\",\"第七号\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["第七号"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "放送法",
                        lawNum: "昭和二十五年法律第百三十二号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 1,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "前項",
                seriesNext: null,
            },
        ];

        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        // console.log(JSON.stringify([...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()), null, 2));
        assert.deepStrictEqual(
            [...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()),
            expectedPointerEnvsList,
        );


        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
  （欠格事由）
第五条　（略）
２　（略）
３　次の各号のいずれかに該当する者には、無線局の免許を与えないことができる。
  一　（略）又は放送法（昭和二十五年法律第百三十二号）に規定する（略）
  二～四　（略）
４　（略）
  一　（略）若しくは前項各号に掲げる者又は放送法第百三条第一項若しくは第百四条（第五号を除く。）の規定による認定の取消し若しくは同法第百三十一条の規定により登録の取消しを受け、その取消しの日から二年を経過しない者
  二～四　（略）
５・６　（略）
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_3-text_5_8",
                    type: "LawTitle",
                    name: "放送法",
                    scope: "[{\"start\":{\"sentenceIndex\":3,\"textOffset\":23},\"end\":{\"sentenceIndex\":9,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":3,\"textOffset\":5},\"end\":{\"sentenceIndex\":3,\"textOffset\":8}}",
                    value: "{\"isCandidate\":false,\"text\":\"昭和二十五年法律第百三十二号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":3,\"textOffset\":9},\"end\":{\"sentenceIndex\":3,\"textOffset\":23}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["放送法"],
                    },
                ],
            },
        ];

        const expectedPointerEnvsList: object[] = [
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "PREV",
                                targetType: "Paragraph",
                                name: "前項",
                                targetScope: "internal",
                                targetTextFragments: "[\"第五条\",\"第三項\"]",
                                targetPath: "Article=5/Paragraph=3",
                                targetContainerID: "container-Law-MainProvision[1]-Article[1][num=5]-Paragraph[3][num=3]",
                            },
                            children: ["前項"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "EACH",
                                targetType: "Item",
                                name: "各号",
                                targetScope: "internal",
                                targetTextFragments: "[\"第五条\",\"第三項\",\"各号\"]",
                                targetPaths: "[\"Article=5/Paragraph=3/Item=1\",\"Article=5/Paragraph=3/Item=2:4\"]",
                                targetContainerIDs: "[\"container-Law-MainProvision[1]-Article[1][num=5]-Paragraph[3][num=3]-Item[1][num=1]\",\"container-Law-MainProvision[1]-Article[1][num=5]-Paragraph[3][num=3]-Item[2][num=2:4]\"]",
                            },
                            children: ["各号"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "前項",
                            containers: ["container-Law-MainProvision[1]-Article[1][num=5]-Paragraph[3][num=3]"],
                        },
                        {
                            text: "各号",
                            containers: [
                                "container-Law-MainProvision[1]-Article[1][num=5]-Paragraph[3][num=3]-Item[1][num=1]",
                                "container-Law-MainProvision[1]-Article[1][num=5]-Paragraph[3][num=3]-Item[2][num=2:4]",
                            ],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: "第百三条第一項",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第百三条",
                                num: "103",
                                targetScope: "external",
                                targetPath: "Article=103",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第百三条\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["第百三条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第一項",
                                num: "1",
                                targetScope: "external",
                                targetPath: "Article=103/Paragraph=1",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第百三条\",\"第一項\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["第一項"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "放送法",
                        lawNum: "昭和二十五年法律第百三十二号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: ["第百四条"],
                seriesPrev: "前項各号",
                seriesNext: "第百四条",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第百四条",
                                num: "104",
                                targetScope: "external",
                                targetPath: "Article=104",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第百四条\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["第百四条"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "放送法",
                        lawNum: "昭和二十五年法律第百三十二号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: "第百三条第一項",
                namingChildren: ["第五号"],
                seriesPrev: "第百三条第一項",
                seriesNext: "第五号",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Item",
                                name: "第五号",
                                num: "5",
                                targetScope: "external",
                                targetPath: "Article=104/Item=5",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第百四条\",\"第五号\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["第五号"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "放送法",
                        lawNum: "昭和二十五年法律第百三十二号",
                    },
                    fqPrefixFragments: ["第百四条"],
                    skipSameCount: 0,
                },
                namingParent: "第百四条",
                namingChildren: [],
                seriesPrev: "第百四条",
                seriesNext: "同法第百三十一条",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "SAME",
                                targetType: "Law",
                                name: "同法",
                                targetLawKind: "法",
                                targetScope: "external",
                                targetPath: "",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["同法"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第百三十一条",
                                num: "131",
                                targetScope: "external",
                                targetPath: "Article=131",
                                targetLawNum: "昭和二十五年法律第百三十二号",
                                targetTextFragments: "[\"第百三十一条\"]",
                                targetSuggestedLawTitle: "放送法",
                            },
                            children: ["第百三十一条"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "放送法",
                        lawNum: "昭和二十五年法律第百三十二号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 1,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "第五号",
                seriesNext: null,
            },
        ];

        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        // console.log(JSON.stringify([...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()), null, 2));
        assert.deepStrictEqual(
            [...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()),
            expectedPointerEnvsList,
        );


        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
  （第一種指定電気通信設備を設置する電気通信事業者等の禁止行為等）
第三十条　（略）
２　（略）
  一　（略）
  二　（略）
３　（略）
４　第一種指定電気通信設備を設置する電気通信事業者は、次に掲げる行為をしてはならない。
  一　他の電気通信事業者の電気通信設備との接続の業務に関して知り得た当該他の電気通信事業者及びその利用者に関する情報を当該業務の用に供する目的以外の目的のために利用し、又は提供すること。
  二　その電気通信業務について、特定の電気通信事業者に対し、不当に優先的な取扱いをし、若しくは利益を与え、又は不当に不利な取扱いをし、若しくは不利益を与えること。
  三　他の電気通信事業者（略）又は電気通信設備の製造業者若しくは販売業者に対し、その業務について、不当に規律をし、又は干渉をすること。
５・６　（略）

第三十一条　（略）
２　第一種指定電気通信設備を設置する電気通信事業者は、次に掲げる行為をしてはならない。ただし、総務省令で定めるやむを得ない理由があるときは、この限りでない。
  一　第一種指定電気通信設備との接続に必要な電気通信設備の設置若しくは保守、土地及びこれに定着する建物その他の工作物の利用又は情報の提供について、特定関係事業者に比して他の電気通信事業者に不利な取扱いをすること。
  二　電気通信役務の提供に関する契約の締結の媒介等その他他の電気通信事業者からの業務の受託について、特定関係事業者に比して他の電気通信事業者に不利な取扱いをすること。
３　第一種指定電気通信設備を設置する電気通信事業者は、電気通信業務又はこれに付随する業務の全部又は一部を子会社に委託する場合には、当該委託に係る業務に関し（略）に掲げる行為（略）が行われないよう、当該委託を受けた子会社に対し必要かつ適切な監督を行わなければならない。
４　総務大臣は、第一種指定電気通信設備を設置する電気通信事業者が第二項各号に掲げる行為を行つていると認めるとき、又は前項の委託を受けた子会社が前条第四項各号に掲げる行為若しくは第二項各号に掲げる行為を行つていると認めるときは、当該電気通信事業者に対し、同項各号に掲げる行為の停止若しくは変更を命じ、又は当該委託を受けた子会社による同条第四項各号に掲げる行為若しくは第二項各号に掲げる行為を停止させ、若しくは変更させるために必要な措置をとるべきことを命ずることができる。
５～８　（略）
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [];

        const expectedPointerEnvsList: object[] = [
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第二項",
                                num: "2",
                                targetScope: "internal",
                                targetTextFragments: "[\"第三十一条\",\"第二項\"]",
                                targetPath: "Article=31/Paragraph=2",
                                targetContainerID: "container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]",
                            },
                            children: ["第二項"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "EACH",
                                targetType: "Item",
                                name: "各号",
                                targetScope: "internal",
                                targetTextFragments: "[\"第三十一条\",\"第二項\",\"各号\"]",
                                targetPaths: "[\"Article=31/Paragraph=2/Item=1\",\"Article=31/Paragraph=2/Item=2\"]",
                                targetContainerIDs: "[\"container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[1][num=1]\",\"container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[2][num=2]\"]",
                            },
                            children: ["各号"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "第二項",
                            containers: ["container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]"],
                        },
                        {
                            text: "各号",
                            containers: [
                                "container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[1][num=1]",
                                "container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[2][num=2]",
                            ],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: "前項",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "PREV",
                                targetType: "Paragraph",
                                name: "前項",
                                targetScope: "internal",
                                targetTextFragments: "[\"第三十一条\",\"第三項\"]",
                                targetPath: "Article=31/Paragraph=3",
                                targetContainerID: "container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[3][num=3]",
                            },
                            children: ["前項"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "前項",
                            containers: ["container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[3][num=3]"],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "第二項各号",
                seriesNext: "前条第四項各号",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "PREV",
                                targetType: "Article",
                                name: "前条",
                                targetScope: "internal",
                                targetTextFragments: "[\"第三十条\"]",
                                targetPath: "Article=30",
                                targetContainerID: "container-Law-MainProvision[1]-Article[1][num=30]",
                            },
                            children: ["前条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第四項",
                                num: "4",
                                targetScope: "internal",
                                targetTextFragments: "[\"第三十条\",\"第四項\"]",
                                targetPath: "Article=30/Paragraph=4",
                                targetContainerID: "container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]",
                            },
                            children: ["第四項"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "EACH",
                                targetType: "Item",
                                name: "各号",
                                targetScope: "internal",
                                targetTextFragments: "[\"第三十条\",\"第四項\",\"各号\"]",
                                targetPaths: "[\"Article=30/Paragraph=4/Item=1\",\"Article=30/Paragraph=4/Item=2\",\"Article=30/Paragraph=4/Item=3\"]",
                                targetContainerIDs: "[\"container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]-Item[1][num=1]\",\"container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]-Item[2][num=2]\",\"container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]-Item[3][num=3]\"]",
                            },
                            children: ["各号"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "前条",
                            containers: ["container-Law-MainProvision[1]-Article[1][num=30]"],
                        },
                        {
                            text: "第四項",
                            containers: ["container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]"],
                        },
                        {
                            text: "各号",
                            containers: [
                                "container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]-Item[1][num=1]",
                                "container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]-Item[2][num=2]",
                                "container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]-Item[3][num=3]",
                            ],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "前項",
                seriesNext: "第二項各号",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第二項",
                                num: "2",
                                targetScope: "internal",
                                targetTextFragments: "[\"第三十一条\",\"第二項\"]",
                                targetPath: "Article=31/Paragraph=2",
                                targetContainerID: "container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]",
                            },
                            children: ["第二項"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "EACH",
                                targetType: "Item",
                                name: "各号",
                                targetScope: "internal",
                                targetTextFragments: "[\"第三十一条\",\"第二項\",\"各号\"]",
                                targetPaths: "[\"Article=31/Paragraph=2/Item=1\",\"Article=31/Paragraph=2/Item=2\"]",
                                targetContainerIDs: "[\"container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[1][num=1]\",\"container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[2][num=2]\"]",
                            },
                            children: ["各号"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "第二項",
                            containers: ["container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]"],
                        },
                        {
                            text: "各号",
                            containers: [
                                "container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[1][num=1]",
                                "container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[2][num=2]",
                            ],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "前条第四項各号",
                seriesNext: "同項各号",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "SAME",
                                targetType: "Paragraph",
                                name: "同項",
                                targetScope: "internal",
                                targetTextFragments: "[\"第三十一条\",\"第二項\"]",
                                targetPath: "Article=31/Paragraph=2",
                                targetContainerID: "container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]",
                            },
                            children: ["同項"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "EACH",
                                targetType: "Item",
                                name: "各号",
                                targetScope: "internal",
                                targetTextFragments: "[\"第三十一条\",\"第二項\",\"各号\"]",
                                targetPaths: "[\"Article=31/Paragraph=2/Item=1\",\"Article=31/Paragraph=2/Item=2\"]",
                                targetContainerIDs: "[\"container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[1][num=1]\",\"container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[2][num=2]\"]",
                            },
                            children: ["各号"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "同項",
                            containers: ["container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]"],
                        },
                        {
                            text: "各号",
                            containers: [
                                "container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[1][num=1]",
                                "container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[2][num=2]",
                            ],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "第二項各号",
                seriesNext: "同条第四項各号",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "SAME",
                                targetType: "Article",
                                name: "同条",
                                targetScope: "internal",
                                targetTextFragments: "[\"第三十条\"]",
                                targetPath: "Article=30",
                                targetContainerID: "container-Law-MainProvision[1]-Article[1][num=30]",
                            },
                            children: ["同条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第四項",
                                num: "4",
                                targetScope: "internal",
                                targetTextFragments: "[\"第三十条\",\"第四項\"]",
                                targetPath: "Article=30/Paragraph=4",
                                targetContainerID: "container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]",
                            },
                            children: ["第四項"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "EACH",
                                targetType: "Item",
                                name: "各号",
                                targetScope: "internal",
                                targetTextFragments: "[\"第三十条\",\"第四項\",\"各号\"]",
                                targetPaths: "[\"Article=30/Paragraph=4/Item=1\",\"Article=30/Paragraph=4/Item=2\",\"Article=30/Paragraph=4/Item=3\"]",
                                targetContainerIDs: "[\"container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]-Item[1][num=1]\",\"container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]-Item[2][num=2]\",\"container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]-Item[3][num=3]\"]",
                            },
                            children: ["各号"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "同条",
                            containers: ["container-Law-MainProvision[1]-Article[1][num=30]"],
                        },
                        {
                            text: "第四項",
                            containers: ["container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]"],
                        },
                        {
                            text: "各号",
                            containers: [
                                "container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]-Item[1][num=1]",
                                "container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]-Item[2][num=2]",
                                "container-Law-MainProvision[1]-Article[1][num=30]-Paragraph[4][num=4]-Item[3][num=3]",
                            ],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "同項各号",
                seriesNext: "第二項各号",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第二項",
                                num: "2",
                                targetScope: "internal",
                                targetTextFragments: "[\"第三十一条\",\"第二項\"]",
                                targetPath: "Article=31/Paragraph=2",
                                targetContainerID: "container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]",
                            },
                            children: ["第二項"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "EACH",
                                targetType: "Item",
                                name: "各号",
                                targetScope: "internal",
                                targetTextFragments: "[\"第三十一条\",\"第二項\",\"各号\"]",
                                targetPaths: "[\"Article=31/Paragraph=2/Item=1\",\"Article=31/Paragraph=2/Item=2\"]",
                                targetContainerIDs: "[\"container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[1][num=1]\",\"container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[2][num=2]\"]",
                            },
                            children: ["各号"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "第二項",
                            containers: ["container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]"],
                        },
                        {
                            text: "各号",
                            containers: [
                                "container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[1][num=1]",
                                "container-Law-MainProvision[1]-Article[2][num=31]-Paragraph[2][num=2]-Item[2][num=2]",
                            ],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "同条第四項各号",
                seriesNext: null,
            },
        ];

        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        // console.log(JSON.stringify([...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()), null, 2));
        assert.deepStrictEqual(
            [...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()),
            expectedPointerEnvsList,
        );


        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
  （代理人）
第十六条　（略）の通知を受けた者（略）は、代理人を選任することができる。
２　代理人は、各自、当事者のために、聴聞に関する一切の行為をすることができる。
３　代理人の資格は、書面で証明しなければならない。
４　代理人がその資格を失ったときは、当該代理人を選任した当事者は、書面でその旨を行政庁に届け出なければならない。

  （参加人）
第十七条　（略）
２　（略）当該聴聞に関する手続に参加する者（略）は、代理人を選任することができる。
３　前条第二項から第四項までの規定は、前項の代理人について準用する。この場合において、同条第二項及び第四項中「当事者」とあるのは、「参加人」と読み替えるものとする。
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        // [...getPointerEnvsResult.value.pointerRangesList.values()].forEach(r => getScope(r, getPointerEnvsResult.value));
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [];

        const expectedPointerEnvsList: object[] = [
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "PREV",
                                targetType: "Article",
                                name: "前条",
                                targetScope: "internal",
                                targetTextFragments: "[\"第十六条\"]",
                                targetPath: "Article=16",
                                targetContainerID: "container-Law-MainProvision[1]-Article[1][num=16]",
                            },
                            children: ["前条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第二項",
                                num: "2",
                                targetScope: "internal",
                                targetTextFragments: "[\"第十六条\",\"第二項\"]",
                                targetPath: "Article=16/Paragraph=2",
                                targetContainerID: "container-Law-MainProvision[1]-Article[1][num=16]-Paragraph[2][num=2]",
                            },
                            children: ["第二項"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "前条",
                            containers: ["container-Law-MainProvision[1]-Article[1][num=16]"],
                        },
                        {
                            text: "第二項",
                            containers: ["container-Law-MainProvision[1]-Article[1][num=16]-Paragraph[2][num=2]"],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: ["第四項"],
                seriesPrev: null,
                seriesNext: "第四項",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第四項",
                                num: "4",
                                targetScope: "internal",
                                targetTextFragments: "[\"第十六条\",\"第四項\"]",
                                targetPath: "Article=16/Paragraph=4",
                                targetContainerID: "container-Law-MainProvision[1]-Article[1][num=16]-Paragraph[4][num=4]",
                            },
                            children: ["第四項"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "第四項",
                            containers: ["container-Law-MainProvision[1]-Article[1][num=16]-Paragraph[4][num=4]"],
                        },
                    ],
                },
                namingParent: "前条第二項",
                namingChildren: [],
                seriesPrev: "前条第二項",
                seriesNext: "前項",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "PREV",
                                targetType: "Paragraph",
                                name: "前項",
                                targetScope: "internal",
                                targetTextFragments: "[\"第十七条\",\"第二項\"]",
                                targetPath: "Article=17/Paragraph=2",
                                targetContainerID: "container-Law-MainProvision[1]-Article[2][num=17]-Paragraph[2][num=2]",
                            },
                            children: ["前項"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "前項",
                            containers: ["container-Law-MainProvision[1]-Article[2][num=17]-Paragraph[2][num=2]"],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "第四項",
                seriesNext: "同条第二項",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "SAME",
                                targetType: "Article",
                                name: "同条",
                                targetScope: "internal",
                                targetTextFragments: "[\"第十六条\"]",
                                targetPath: "Article=16",
                                targetContainerID: "container-Law-MainProvision[1]-Article[1][num=16]",
                            },
                            children: ["同条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第二項",
                                num: "2",
                                targetScope: "internal",
                                targetTextFragments: "[\"第十六条\",\"第二項\"]",
                                targetPath: "Article=16/Paragraph=2",
                                targetContainerID: "container-Law-MainProvision[1]-Article[1][num=16]-Paragraph[2][num=2]",
                            },
                            children: ["第二項"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "同条",
                            containers: ["container-Law-MainProvision[1]-Article[1][num=16]"],
                        },
                        {
                            text: "第二項",
                            containers: ["container-Law-MainProvision[1]-Article[1][num=16]-Paragraph[2][num=2]"],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: ["第四項"],
                seriesPrev: "前項",
                seriesNext: "第四項",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第四項",
                                num: "4",
                                targetScope: "internal",
                                targetTextFragments: "[\"第十六条\",\"第四項\"]",
                                targetPath: "Article=16/Paragraph=4",
                                targetContainerID: "container-Law-MainProvision[1]-Article[1][num=16]-Paragraph[4][num=4]",
                            },
                            children: ["第四項"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "第四項",
                            containers: ["container-Law-MainProvision[1]-Article[1][num=16]-Paragraph[4][num=4]"],
                        },
                    ],
                },
                namingParent: "同条第二項",
                namingChildren: [],
                seriesPrev: "同条第二項",
                seriesNext: null,
            },
        ];

        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        // console.log(JSON.stringify([...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()), null, 2));
        assert.deepStrictEqual(
            [...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()),
            expectedPointerEnvsList,
        );


        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
      附　則

  （施行期日）
１　この法律は、公布の日から起算して一年を超えない範囲内において政令で定める日から施行する。

  （経過措置）
２　この法律の施行前に第十五条第一項又は第三十条の規定による通知に相当する行為がされた場合においては、当該通知に相当する行為に係る不利益処分の手続に関しては、第三章の規定にかかわらず、なお従前の例による。

３　この法律の施行前に、届出その他政令で定める行為（以下「届出等」という。）がされた後一定期間内に限りすることができることとされている不利益処分に係る当該届出等がされた場合においては、当該不利益処分に係る手続に関しては、第三章の規定にかかわらず、なお従前の例による。
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_2-text_27_30",
                    type: "Keyword",
                    name: "届出等",
                    scope: "[{\"start\":{\"sentenceIndex\":2,\"textOffset\":31},\"end\":{\"sentenceIndex\":3,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":2,\"textOffset\":27},\"end\":{\"sentenceIndex\":2,\"textOffset\":30}}",
                    value: "{\"isCandidate\":true,\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":2,\"textOffset\":0},\"end\":{\"sentenceIndex\":2,\"textOffset\":26}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["届出等"],
                    },
                ],
            },
        ];

        const expected: JsonEL[] = [
            {
                tag: "____VarRef",
                attr: {
                    refName: "届出等",
                    declarationID: "decl-sentence_2-text_27_30",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":2,\"textOffset\":75},\"end\":{\"sentenceIndex\":2,\"textOffset\":78}}",
                },
                children: ["届出等"],
            },
        ];
        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        const varRefs = result.value.varRefs.sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(varRefs.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            varRefs.map(r => r.json(true)),
            expected,
        );

        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
第三条　次に掲げる処分及び行政指導については、次章から第四章の二までの規定は、適用しない。
  九　公務員（国家公務員法（昭和二十二年法律第百二十号）第二条第一項に規定する国家公務員及び地方公務員法（昭和二十五年法律第二百六十一号）第三条第一項に規定する地方公務員をいう。以下同じ。）又は公務員であった者に対してその職務又は身分に関してされる処分及び行政指導
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_1-text_0_3",
                    type: "Keyword",
                    name: "公務員",
                    scope: "[{\"start\":{\"sentenceIndex\":1,\"textOffset\":91},\"end\":{\"sentenceIndex\":2,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":1,\"textOffset\":0},\"end\":{\"sentenceIndex\":1,\"textOffset\":3}}",
                    value: "{\"isCandidate\":true,\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":1,\"textOffset\":4},\"end\":{\"sentenceIndex\":1,\"textOffset\":91}}}",
                },
                children: ["公務員"],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_1-text_4_10",
                    type: "LawTitle",
                    name: "国家公務員法",
                    scope: "[{\"start\":{\"sentenceIndex\":1,\"textOffset\":24},\"end\":{\"sentenceIndex\":2,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":1,\"textOffset\":4},\"end\":{\"sentenceIndex\":1,\"textOffset\":10}}",
                    value: "{\"isCandidate\":false,\"text\":\"昭和二十二年法律第百二十号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":1,\"textOffset\":11},\"end\":{\"sentenceIndex\":1,\"textOffset\":24}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["国家公務員法"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_1-text_43_49",
                    type: "LawTitle",
                    name: "地方公務員法",
                    scope: "[{\"start\":{\"sentenceIndex\":1,\"textOffset\":65},\"end\":{\"sentenceIndex\":2,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":1,\"textOffset\":43},\"end\":{\"sentenceIndex\":1,\"textOffset\":49}}",
                    value: "{\"isCandidate\":false,\"text\":\"昭和二十五年法律第二百六十一号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":1,\"textOffset\":50},\"end\":{\"sentenceIndex\":1,\"textOffset\":65}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["地方公務員法"],
                    },
                ],
            },
        ];

        const expected: JsonEL[] = [
            {
                tag: "____VarRef",
                attr: {
                    refName: "公務員",
                    declarationID: "decl-sentence_1-text_0_3",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":1,\"textOffset\":94},\"end\":{\"sentenceIndex\":1,\"textOffset\":97}}",
                },
                children: ["公務員"],
            },
        ];

        const expectedPointerEnvsList: object[] = [
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NEXT",
                                targetType: "Chapter",
                                name: "次章",
                            },
                            children: ["次章"],
                        },
                    ],
                },
                located: null,
                namingParent: null,
                namingChildren: ["第四章の二"],
                seriesPrev: null,
                seriesNext: "第四章の二",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Chapter",
                                name: "第四章の二",
                                num: "4_2",
                            },
                            children: ["第四章の二"],
                        },
                    ],
                },
                located: null,
                namingParent: "次章",
                namingChildren: [],
                seriesPrev: "次章",
                seriesNext: null,
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第二条",
                                num: "2",
                                targetScope: "external",
                                targetPath: "Article=2",
                                targetLawNum: "昭和二十二年法律第百二十号",
                                targetTextFragments: "[\"第二条\"]",
                                targetSuggestedLawTitle: "国家公務員法",
                            },
                            children: ["第二条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第一項",
                                num: "1",
                                targetScope: "external",
                                targetPath: "Article=2/Paragraph=1",
                                targetLawNum: "昭和二十二年法律第百二十号",
                                targetTextFragments: "[\"第二条\",\"第一項\"]",
                                targetSuggestedLawTitle: "国家公務員法",
                            },
                            children: ["第一項"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "国家公務員法",
                        lawNum: "昭和二十二年法律第百二十号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: "第三条第一項",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第三条",
                                num: "3",
                                targetScope: "external",
                                targetPath: "Article=3",
                                targetLawNum: "昭和二十五年法律第二百六十一号",
                                targetTextFragments: "[\"第三条\"]",
                                targetSuggestedLawTitle: "地方公務員法",
                            },
                            children: ["第三条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第一項",
                                num: "1",
                                targetScope: "external",
                                targetPath: "Article=3/Paragraph=1",
                                targetLawNum: "昭和二十五年法律第二百六十一号",
                                targetTextFragments: "[\"第三条\",\"第一項\"]",
                                targetSuggestedLawTitle: "地方公務員法",
                            },
                            children: ["第一項"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "地方公務員法",
                        lawNum: "昭和二十五年法律第二百六十一号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "第二条第一項",
                seriesNext: null,
            },
        ];

        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        const varRefs = result.value.varRefs.sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(varRefs.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            varRefs.map(r => r.json(true)),
            expected,
        );

        // console.log(JSON.stringify([...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()), null, 2));
        assert.deepStrictEqual(
            [...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()),
            expectedPointerEnvsList,
        );

        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
行政手続法施行令
（平成六年政令第二百六十五号）

:enact-statement:内閣は、行政手続法（平成五年法律第八十八号）第四条第二項第二号（略）の規定に基づき、この政令を制定する。

  （申請に対する処分及び不利益処分に関する規定の適用が除外される法人）
第一条　行政手続法（以下「法」という。）第四条第二項第二号の政令で定める

  （不利益処分をしようとする場合の手続を要しない処分）
第二条　法第十三条第二項第五号の政令で定める処分は、次に掲げる処分とする。
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_0-text_4_9",
                    type: "LawTitle",
                    name: "行政手続法",
                    scope: "[{\"start\":{\"sentenceIndex\":0,\"textOffset\":21},\"end\":{\"sentenceIndex\":3,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":0,\"textOffset\":4},\"end\":{\"sentenceIndex\":0,\"textOffset\":9}}",
                    value: "{\"isCandidate\":false,\"text\":\"平成五年法律第八十八号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":0,\"textOffset\":10},\"end\":{\"sentenceIndex\":0,\"textOffset\":21}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["行政手続法"],
                    },
                ],
            },
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_1-text_9_10",
                    type: "LawTitle",
                    name: "法",
                    scope: "[{\"start\":{\"sentenceIndex\":1,\"textOffset\":11},\"end\":{\"sentenceIndex\":3,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":1,\"textOffset\":9},\"end\":{\"sentenceIndex\":1,\"textOffset\":10}}",
                    value: "{\"isCandidate\":false,\"text\":\"平成五年法律第八十八号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":1,\"textOffset\":0},\"end\":{\"sentenceIndex\":1,\"textOffset\":5}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["法"],
                    },
                ],
            },
        ];

        const expected: JsonEL[] = [
            {
                tag: "____VarRef",
                attr: {
                    refName: "行政手続法",
                    declarationID: "decl-sentence_0-text_4_9",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":1,\"textOffset\":0},\"end\":{\"sentenceIndex\":1,\"textOffset\":5}}",
                },
                children: ["行政手続法"],
            },
            {
                tag: "____VarRef",
                attr: {
                    refName: "法",
                    declarationID: "decl-sentence_1-text_9_10",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":2,\"textOffset\":0},\"end\":{\"sentenceIndex\":2,\"textOffset\":1}}",
                },
                children: ["法"],
            },
        ];

        const expectedPointerEnvsList: object[] = [
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第四条",
                                num: "4",
                                targetScope: "external",
                                targetPath: "Article=4",
                                targetLawNum: "平成五年法律第八十八号",
                                targetTextFragments: "[\"第四条\"]",
                                targetSuggestedLawTitle: "行政手続法",
                            },
                            children: ["第四条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第二項",
                                num: "2",
                                targetScope: "external",
                                targetPath: "Article=4/Paragraph=2",
                                targetLawNum: "平成五年法律第八十八号",
                                targetTextFragments: "[\"第四条\",\"第二項\"]",
                                targetSuggestedLawTitle: "行政手続法",
                            },
                            children: ["第二項"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Item",
                                name: "第二号",
                                num: "2",
                                targetScope: "external",
                                targetPath: "Article=4/Paragraph=2/Item=2",
                                targetLawNum: "平成五年法律第八十八号",
                                targetTextFragments: "[\"第四条\",\"第二項\",\"第二号\"]",
                                targetSuggestedLawTitle: "行政手続法",
                            },
                            children: ["第二号"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "行政手続法",
                        lawNum: "平成五年法律第八十八号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: "この政令",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "HERE",
                                targetType: "Law",
                                name: "この政令",
                                targetScope: "internal",
                                targetTextFragments: "[]",
                                targetPath: "",
                                targetContainerID: "container-Law",
                            },
                            children: ["この政令"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "この政令",
                            containers: ["container-Law"],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "第四条第二項第二号",
                seriesNext: null,
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第四条",
                                num: "4",
                                targetScope: "external",
                                targetPath: "Article=4",
                                targetLawNum: "平成五年法律第八十八号",
                                targetTextFragments: "[\"第四条\"]",
                                targetSuggestedLawTitle: "行政手続法",
                            },
                            children: ["第四条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第二項",
                                num: "2",
                                targetScope: "external",
                                targetPath: "Article=4/Paragraph=2",
                                targetLawNum: "平成五年法律第八十八号",
                                targetTextFragments: "[\"第四条\",\"第二項\"]",
                                targetSuggestedLawTitle: "行政手続法",
                            },
                            children: ["第二項"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Item",
                                name: "第二号",
                                num: "2",
                                targetScope: "external",
                                targetPath: "Article=4/Paragraph=2/Item=2",
                                targetLawNum: "平成五年法律第八十八号",
                                targetTextFragments: "[\"第四条\",\"第二項\",\"第二号\"]",
                                targetSuggestedLawTitle: "行政手続法",
                            },
                            children: ["第二号"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "行政手続法",
                        lawNum: "平成五年法律第八十八号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: null,
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第十三条",
                                num: "13",
                                targetScope: "external",
                                targetPath: "Article=13",
                                targetLawNum: "平成五年法律第八十八号",
                                targetTextFragments: "[\"第十三条\"]",
                                targetSuggestedLawTitle: "行政手続法",
                            },
                            children: ["第十三条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第二項",
                                num: "2",
                                targetScope: "external",
                                targetPath: "Article=13/Paragraph=2",
                                targetLawNum: "平成五年法律第八十八号",
                                targetTextFragments: "[\"第十三条\",\"第二項\"]",
                                targetSuggestedLawTitle: "行政手続法",
                            },
                            children: ["第二項"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Item",
                                name: "第五号",
                                num: "5",
                                targetScope: "external",
                                targetPath: "Article=13/Paragraph=2/Item=5",
                                targetLawNum: "平成五年法律第八十八号",
                                targetTextFragments: "[\"第十三条\",\"第二項\",\"第五号\"]",
                                targetSuggestedLawTitle: "行政手続法",
                            },
                            children: ["第五号"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "行政手続法",
                        lawNum: "平成五年法律第八十八号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: null,
            },
        ];

        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        const varRefs = result.value.varRefs.sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(varRefs.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            varRefs.map(r => r.json(true)),
            expected,
        );

        // console.log(JSON.stringify([...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()), null, 2));
        assert.deepStrictEqual(
            [...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()),
            expectedPointerEnvsList,
        );

        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
      第二章　無線局の免許等

        第一節　無線局の免許

  （欠格事由）
第五条　（略）
２　（略）
  一・二　（略）
  三　船舶の無線局（船舶に開設する無線局のうち、電気通信業務（電気通信事業法（昭和五十九年法律第八十六号）（略）に規定する電気通信業務をいう。（略））を行うことを目的とするもの以外のもの（略））
  四～九　（略）
３～６　（略）

  （電気通信紛争処理委員会によるあつせん及び仲裁）
第二十七条の三十八　免許等を受けて無線局（電気通信業務その他の総務省令で定める業務を行うことを目的とするものに限る。（略））を開設し、（略）
２～６　（略）

      附　則　抄

  （無線従事者に関する経過規定）
５　（略）

  （この法律の施行前になした処分等）
９　第五項又は（略）に規定するものの外、（略）

  （電報の事業に関する経過措置）
１３　電気通信事業法附則第五条第一項の規定により電報の事業が電気通信事業とみなされる間は、第二十七条の三十八第一項、（略）に規定する電気通信業務には、当該電報の事業に係る業務が含まれるものとする。
`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [
            {
                tag: "____Declaration",
                attr: {
                    declarationID: "decl-sentence_3-text_28_35",
                    type: "LawTitle",
                    name: "電気通信事業法",
                    scope: "[{\"start\":{\"sentenceIndex\":3,\"textOffset\":49},\"end\":{\"sentenceIndex\":11,\"textOffset\":0}}]",
                    nameSentenceTextRange: "{\"start\":{\"sentenceIndex\":3,\"textOffset\":28},\"end\":{\"sentenceIndex\":3,\"textOffset\":35}}",
                    value: "{\"isCandidate\":false,\"text\":\"昭和五十九年法律第八十六号\",\"sentenceTextRange\":{\"start\":{\"sentenceIndex\":3,\"textOffset\":36},\"end\":{\"sentenceIndex\":3,\"textOffset\":49}}}",
                },
                children: [
                    {
                        tag: "__Text",
                        attr: {},
                        children: ["電気通信事業法"],
                    },
                ],
            },
        ];

        const expected: JsonEL[] = [
            {
                tag: "____VarRef",
                attr: {
                    refName: "電気通信事業法",
                    declarationID: "decl-sentence_3-text_28_35",
                    refSentenceTextRange: "{\"start\":{\"sentenceIndex\":10,\"textOffset\":0},\"end\":{\"sentenceIndex\":10,\"textOffset\":7}}",
                },
                children: ["電気通信事業法"],
            },
        ];

        const expectedPointerEnvsList: object[] = [
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第五項",
                                num: "5",
                                targetScope: "internal",
                                targetTextFragments: "[\"附則\",\"第五項\"]",
                                targetPath: "SupplProvision/Paragraph=5",
                                targetContainerID: "container-Law-SupplProvision[1]-Paragraph[1][num=5]",
                            },
                            children: ["第五項"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "第五項",
                            containers: ["container-Law-SupplProvision[1]-Paragraph[1][num=5]"],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: null,
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "SupplProvision",
                                name: "附則",
                                targetScope: "external",
                                targetPath: "SupplProvision[1]",
                                targetLawNum: "昭和五十九年法律第八十六号",
                                targetTextFragments: "[\"附則\"]",
                                targetSuggestedLawTitle: "電気通信事業法",
                            },
                            children: ["附則"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第五条",
                                num: "5",
                                targetScope: "external",
                                targetPath: "SupplProvision[1]/Article=5",
                                targetLawNum: "昭和五十九年法律第八十六号",
                                targetTextFragments: "[\"附則\",\"第五条\"]",
                                targetSuggestedLawTitle: "電気通信事業法",
                            },
                            children: ["第五条"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第一項",
                                num: "1",
                                targetScope: "external",
                                targetPath: "SupplProvision[1]/Article=5/Paragraph=1",
                                targetLawNum: "昭和五十九年法律第八十六号",
                                targetTextFragments: "[\"附則\",\"第五条\",\"第一項\"]",
                                targetSuggestedLawTitle: "電気通信事業法",
                            },
                            children: ["第一項"],
                        },
                    ],
                },
                located: {
                    type: "external",
                    lawRef: {
                        suggestedLawTitle: "電気通信事業法",
                        lawNum: "昭和五十九年法律第八十六号",
                    },
                    fqPrefixFragments: [],
                    skipSameCount: 0,
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: "第二十七条の三十八第一項",
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Article",
                                name: "第二十七条の三十八",
                                num: "27_38",
                                targetScope: "internal",
                                targetTextFragments: "[\"第二十七条の三十八\"]",
                                targetPath: "Article=27_38",
                                targetContainerID: "container-Law-MainProvision[1]-Chapter[1][num=2]-Section[1][num=1]-Article[2][num=27_38]",
                            },
                            children: ["第二十七条の三十八"],
                        },
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "Paragraph",
                                name: "第一項",
                                num: "1",
                                targetScope: "internal",
                                targetTextFragments: "[\"第二十七条の三十八\",\"第一項\"]",
                                targetPath: "Article=27_38/Paragraph=1",
                                targetContainerID: "container-Law-MainProvision[1]-Chapter[1][num=2]-Section[1][num=1]-Article[2][num=27_38]-Paragraph[1][num=1]",
                            },
                            children: ["第一項"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "第二十七条の三十八",
                            containers: ["container-Law-MainProvision[1]-Chapter[1][num=2]-Section[1][num=1]-Article[2][num=27_38]"],
                        },
                        {
                            text: "第一項",
                            containers: ["container-Law-MainProvision[1]-Chapter[1][num=2]-Section[1][num=1]-Article[2][num=27_38]-Paragraph[1][num=1]"],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: "附則第五条第一項",
                seriesNext: null,
            },
        ];

        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        const varRefs = result.value.varRefs.sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(varRefs.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            varRefs.map(r => r.json(true)),
            expected,
        );

        // console.log(JSON.stringify([...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()), null, 2));
        assert.deepStrictEqual(
            [...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()),
            expectedPointerEnvsList,
        );

        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
  （検査等事業者の登録）
第二十四条の二　無線設備等の検査又は点検の事業を行う者は、総務大臣の登録を受けることができる。
２　（略）
３　（略）
４　（略）
  一　別表第一に掲げる条件のいずれかに適合する知識経験を有する者が無線設備等の点検を行うものであること。
  二　別表第二に掲げる測定器その他の設備であつて、次のいずれかに掲げる<Ruby>較<Rt>こう</Rt></Ruby>正又は校正（略）
    イ　（略）
    ロ　（略）
    ハ　（略）
    ニ　別表第三の下欄に掲げる測定器その他の設備であつて、（略）
  三　別表第四に掲げる条件のいずれかに適合する知識経験を有する者が無線設備等の検査（点検である部分を除く。）を行うものであること。
  四　（略）
５　（略）
６　（略）

# 別表第一（第二十四条の二関係）

  # 一　第一級総合無線通信士、第二級総合無線通信士、第三級総合無線通信士、第一級海上無線通信士、第二級海上無線通信士、第四級海上無線通信士、航空無線通信士、第一級陸上無線技術士、第二級陸上無線技術士、陸上特殊無線技士又は第一級アマチュア無線技士の資格を有すること。


# 別表第二（第二十四条の二関係）

  # 一　周波数計

# 別表第三（第二十四条の二、第三十八条の三、第三十八条の八関係）

  * - 事業の区分
    - 測定器その他の設備

# 別表第四（第二十四条の二、第三十八条の三、第三十八条の八関係）

  # 一　（略）

`;
        const inputElToBeModified = parse(lawtext).value;
        const sentenceEnvsStruct = getSentenceEnvs(inputElToBeModified);
        const appdxPointersResult = detectPointers(inputElToBeModified);
        const appdxPointers = appdxPointersResult.value;
        const pointerEnvsStruct = getPointerEnvs({ sentenceEnvsStruct, appdxPointers }).value;
        const { declarations, lawRefByDeclarationID } = detectDeclarations(sentenceEnvsStruct, pointerEnvsStruct, await getLawTitleLength()).value;

        const expectedDeclarations: JsonEL[] = [];

        const expected: JsonEL[] = [];

        const expectedPointerEnvsList: object[] = [
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "APPDX",
                                name: "別表第一",
                                num: "1",
                                targetScope: "internal",
                                targetTextFragments: "[\"別表第一\"]",
                                targetPath: "AppdxTable[1]",
                                targetContainerID: "container-Law-AppdxTable[1]",
                            },
                            children: ["別表第一"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "別表第一",
                            containers: ["container-Law-AppdxTable[1]"],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: null,
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "APPDX",
                                name: "別表第二",
                                num: "2",
                                targetScope: "internal",
                                targetTextFragments: "[\"別表第二\"]",
                                targetPath: "AppdxTable[2]",
                                targetContainerID: "container-Law-AppdxTable[2]",
                            },
                            children: ["別表第二"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "別表第二",
                            containers: ["container-Law-AppdxTable[2]"],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: null,
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "APPDX",
                                name: "別表第三",
                                num: "3",
                                targetScope: "internal",
                                targetTextFragments: "[\"別表第三\"]",
                                targetPath: "AppdxTable[3]",
                                targetContainerID: "container-Law-AppdxTable[3]",
                            },
                            children: ["別表第三"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "別表第三",
                            containers: ["container-Law-AppdxTable[3]"],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: null,
            },
            {
                pointer: {
                    tag: "____Pointer",
                    attr: {},
                    children: [
                        {
                            tag: "____PF",
                            attr: {
                                relPos: "NAMED",
                                targetType: "APPDX",
                                name: "別表第四",
                                num: "4",
                                targetScope: "internal",
                                targetTextFragments: "[\"別表第四\"]",
                                targetPath: "AppdxTable[4]",
                                targetContainerID: "container-Law-AppdxTable[4]",
                            },
                            children: ["別表第四"],
                        },
                    ],
                },
                located: {
                    type: "internal",
                    fragments: [
                        {
                            text: "別表第四",
                            containers: ["container-Law-AppdxTable[4]"],
                        },
                    ],
                },
                namingParent: null,
                namingChildren: [],
                seriesPrev: null,
                seriesNext: null,
            },
        ];

        const expectedErrorMessages: string[] = [];

        const result = detectVariableReferences(sentenceEnvsStruct, declarations, lawRefByDeclarationID, pointerEnvsStruct);
        for (const pointerRanges of pointerEnvsStruct.pointerRangesList) getScope({
            pointerRangesToBeModified: pointerRanges,
            pointerEnvsStruct,
            locateOptions: {
                declarations: declarations.db,
                lawRefByDeclarationID,
            },
        });

        const declarationsList = declarations.values().sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(declarationsList.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            declarationsList.map(r => r.json(true)),
            expectedDeclarations,
        );

        const varRefs = result.value.varRefs.sort((a, b) => (a.range && b.range) ? ((a.range[0] - b.range[0]) || (a.range[1] - b.range[1])) : 0);
        // console.log(JSON.stringify(varRefs.map(r => r.json(true)), null, 2));
        assert.deepStrictEqual(
            varRefs.map(r => r.json(true)),
            expected,
        );

        // console.log(JSON.stringify([...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()), null, 2));
        assert.deepStrictEqual(
            [...pointerEnvsStruct.pointerEnvByEL.values()].map(r => r.json()),
            expectedPointerEnvsList,
        );

        assert.deepStrictEqual(result.errors.map(e => e.message), expectedErrorMessages);

        assertELVaridity(inputElToBeModified, lawtext, true);
    });

    it("Success case: name including a Ruby", async () => {
        /* eslint-disable no-irregular-whitespace */
        // The name "泡消火薬剤" (without Rt, consistent with the sentence text) is split into the elements by the Ruby
        // (Ruby "泡", "消火薬剤の性状は、…"). The name is searched across the elements,
        // and the VarRef keeps the original elements including the Ruby (removing the VarRef restores the original law).
        const lawtext = `\
  （定義）
第二条　この省令において、次の各号に掲げる用語の意義は、当該各号に定めるところによる。
  一　<Ruby>泡<Rt>あわ</Rt></Ruby>消火薬剤　基剤に<Ruby>泡<Rt>あわ</Rt></Ruby>安定剤その他の薬剤を添加した液状のもので、水（海水を含む。以下第六号において同じ。）と一定の濃度に混合し、空気又は不活性気体を機械的に混入し、<Ruby>泡<Rt>あわ</Rt></Ruby>を発生させ、消火に使用する薬剤をいう。

  （性状）
第三条　<Ruby>泡<Rt>あわ</Rt></Ruby>消火薬剤の性状は、次の各号に適合するものでなければならない。
  一　均質であること。
  二　変質防止のための有効な措置が講じられていること。
  三　発生した<Ruby>泡<Rt>あわ</Rt></Ruby>は、石油類その他の可燃性液体の表面を流動展開し、かつ、木材その他の固体の表面に付着するものであること。
  四　著しい毒性又は損傷性を有しないものであること。
`;
        const law = parse(lawtext).value;
        const textBeforeAnalysis = law.text();
        const analysis = await analyze({ elToBeModified: law });
        assertELVaridity(law, lawtext, true);
        assert.strictEqual(law.text(), textBeforeAnalysis);

        const varRefs = analysis.variableReferences.filter(v => v.attr.refName === "泡消火薬剤");
        assert.deepStrictEqual(
            varRefs.map(v => [v.attr.declarationID, v.refSentenceTextRange]),
            [
                [
                    "decl-sentence_1-text_0_5",
                    {
                        start: { sentenceIndex: 3, textOffset: 0 },
                        end: { sentenceIndex: 3, textOffset: 5 },
                    },
                ],
            ],
        );
        assert.deepStrictEqual(
            varRefs[0].children.map(c => (typeof c === "string") ? c : [c.tag, c.text()]),
            [["Ruby", "泡あわ"], ["__Text", "消火薬剤"]],
        );
    });

    it("Success case: inline name declaration including a Ruby", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
  （重被<Ruby>牽<Rt>けん</Rt></Ruby>引車を<Ruby>牽<Rt>けん</Rt></Ruby>引する<Ruby>牽<Rt>けん</Rt></Ruby>引自動車の通行区分）
第七十五条の八の二　<Ruby>牽<Rt>けん</Rt></Ruby>引するための構造及び装置を有する大型自動車、中型自動車、準中型自動車、普通自動車又は大型特殊自動車（以下「<Ruby>牽<Rt>けん</Rt></Ruby>引自動車」という。）で重被<Ruby>牽<Rt>けん</Rt></Ruby>引車を<Ruby>牽<Rt>けん</Rt></Ruby>引しているものが車両通行帯の設けられた自動車専用道路（次項に規定するものに限る。）又は高速自動車国道の本線車道を通行する場合における当該<Ruby>牽<Rt>けん</Rt></Ruby>引自動車の通行の区分については、第二十条の規定は、適用しない。この場合においては、次項から第四項までの規定に定めるところによる。
２　前項の<Ruby>牽<Rt>けん</Rt></Ruby>引自動車は、車両通行帯の設けられた自動車専用道路（道路標識等により指定された区間に限る。）の本線車道においては、当該本線車道の左側端から数えて一番目の車両通行帯を通行しなければならない。
`;
        const law = parse(lawtext).value;
        const textBeforeAnalysis = law.text();
        const analysis = await analyze({ elToBeModified: law });
        assertELVaridity(law, lawtext, true);
        assert.strictEqual(law.text(), textBeforeAnalysis);

        const declarations = analysis.declarations.values().filter(d => d.attr.name === "牽引自動車");
        assert.deepStrictEqual(
            declarations.map(d => [d.attr.declarationID, d.attr.type, d.nameSentenceTextRange]),
            [
                [
                    "decl-sentence_0-text_54_59",
                    "Keyword",
                    {
                        start: { sentenceIndex: 0, textOffset: 54 },
                        end: { sentenceIndex: 0, textOffset: 59 },
                    },
                ],
            ],
        );
        assert.deepStrictEqual(
            declarations[0].children.map(c => (typeof c === "string") ? c : [c.tag, c.text()]),
            [["Ruby", "牽けん"], ["__Text", "引自動車"]],
        );

        // "当該牽引自動車" in the same paragraph, and "前項の牽引自動車" in the next paragraph.
        const varRefs = analysis.variableReferences.filter(v => v.attr.refName === "牽引自動車");
        assert.deepStrictEqual(
            varRefs.map(v => [v.attr.declarationID, v.refSentenceTextRange]),
            [
                [
                    "decl-sentence_0-text_54_59",
                    {
                        start: { sentenceIndex: 0, textOffset: 141 },
                        end: { sentenceIndex: 0, textOffset: 146 },
                    },
                ],
                [
                    "decl-sentence_0-text_54_59",
                    {
                        start: { sentenceIndex: 2, textOffset: 3 },
                        end: { sentenceIndex: 2, textOffset: 8 },
                    },
                ],
            ],
        );
    });

    it("Success case: short name following a LawNum including a Ruby", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
      附　則
１　この法律は、公布の日から施行し、同日以後に天災による被害農林漁業者等に対する資金の融通に関する暫定措置法（以下「天災融資法」という。）第二条第一項の規定による指定又は開拓営農振興臨時措置法第五条の二第一項の規定による指定のあつた天災又は異常な天然現象及び同日以後に激<Ruby>甚<Rt>じん</Rt></Ruby>災害に対処するための特別の財政援助等に関する法律（昭和三十七年法律第百五十号。以下「激<Ruby>甚<Rt>じん</Rt></Ruby>災害法」という。）第二条第二項の規定により同法第八条第一項に規定する措置が指定された災害につき適用する。
２　この法律の施行の日の前日までに天災融資法第二条第一項の規定による指定又は開拓営農振興臨時措置法第五条の二第一項の規定による指定のあつた天災又は異常な天然現象及び同日までに激<Ruby>甚<Rt>じん</Rt></Ruby>災害法第二条第二項の規定により同法第八条第一項に規定する措置が指定された災害であつて、昭和三十九年七月一日以後に発生したものについては、前項の規定にかかわらず、この法律の施行の日から、それぞれ、改正後の天災融資法第二条第四項第一号及び第二号、改正後の開拓営農振興臨時措置法第五条の二第二項並びに改正後の激<Ruby>甚<Rt>じん</Rt></Ruby>災害法第八条第一項の規定を適用する。
`;
        const law = parse(lawtext).value;
        const textBeforeAnalysis = law.text();
        const analysis = await analyze({ elToBeModified: law });
        assertELVaridity(law, lawtext, true);
        assert.strictEqual(law.text(), textBeforeAnalysis);

        const declarations = analysis.declarations.values().filter(d => d.attr.name === "激甚災害法");
        assert.deepStrictEqual(
            declarations.map(d => [d.attr.declarationID, d.attr.type, d.nameSentenceTextRange, d.value]),
            [
                [
                    "decl-sentence_0-text_176_181",
                    "LawTitle",
                    {
                        start: { sentenceIndex: 0, textOffset: 176 },
                        end: { sentenceIndex: 0, textOffset: 181 },
                    },
                    {
                        isCandidate: false,
                        text: "昭和三十七年法律第百五十号",
                        sentenceTextRange: {
                            start: { sentenceIndex: 0, textOffset: 159 },
                            end: { sentenceIndex: 0, textOffset: 172 },
                        },
                    },
                ],
            ],
        );
        assert.deepStrictEqual(
            declarations[0].children.map(c => (typeof c === "string") ? c : [c.tag, c.text()]),
            [["__Text", "激"], ["Ruby", "甚じん"], ["__Text", "災害法"]],
        );

        // "激甚災害法第二条第二項" and "改正後の激甚災害法第八条第一項" in the next paragraph.
        const varRefs = analysis.variableReferences.filter(v => v.attr.refName === "激甚災害法");
        assert.deepStrictEqual(
            varRefs.map(v => [v.attr.declarationID, v.refSentenceTextRange]),
            [
                [
                    "decl-sentence_0-text_176_181",
                    {
                        start: { sentenceIndex: 1, textOffset: 85 },
                        end: { sentenceIndex: 1, textOffset: 90 },
                    },
                ],
                [
                    "decl-sentence_0-text_176_181",
                    {
                        start: { sentenceIndex: 1, textOffset: 238 },
                        end: { sentenceIndex: 1, textOffset: 243 },
                    },
                ],
            ],
        );
    });

    it("Success case: name list item \"「…」とは、…をいう。\" including a Ruby", async () => {
        /* eslint-disable no-irregular-whitespace */
        const lawtext = `\
電波法施行規則
（昭和二十五年電波監理委員会規則第十四号）

:enact-statement:電波法（昭和二十五年法律第百三十一号）第四条の規定に基き、この規則を制定する。

  （定義等）
第二条　電波法に基づく命令の規定の解釈に関しては、別に規定するもののほか、次の定義に従うものとする。
  六十八　「空中線電力」とは、<Ruby>尖<Rt>せん</Rt></Ruby>頭電力、平均電力、搬送波電力又は規格電力をいう。
  六十九　「<Ruby>尖<Rt>せん</Rt></Ruby>頭電力」とは、通常の動作状態において、変調包絡線の最高<Ruby>尖<Rt>せん</Rt></Ruby>頭における無線周波数一サイクルの間に送信機から空中線系の給電線に供給される平均の電力をいう。
`;
        const law = parse(lawtext).value;
        const textBeforeAnalysis = law.text();
        const analysis = await analyze({ elToBeModified: law });
        assertELVaridity(law, lawtext, true);
        assert.strictEqual(law.text(), textBeforeAnalysis);

        const declarations = analysis.declarations.values().filter(d => d.attr.name === "尖頭電力");
        assert.deepStrictEqual(
            declarations.map(d => [d.attr.declarationID, d.attr.type, d.nameSentenceTextRange, d.value]),
            [
                [
                    "decl-sentence_3-text_1_5",
                    "Keyword",
                    {
                        start: { sentenceIndex: 3, textOffset: 1 },
                        end: { sentenceIndex: 3, textOffset: 5 },
                    },
                    {
                        isCandidate: false,
                        text: "通常の動作状態において、変調包絡線の最高尖頭における無線周波数一サイクルの間に送信機から空中線系の給電線に供給される平均の電力",
                        sentenceTextRange: {
                            start: { sentenceIndex: 3, textOffset: 9 },
                            end: { sentenceIndex: 3, textOffset: 72 },
                        },
                    },
                ],
            ],
        );
        assert.deepStrictEqual(
            declarations[0].children.map(c => (typeof c === "string") ? c : [c.tag, c.text()]),
            [["Ruby", "尖せん"], ["__Text", "頭電力"]],
        );

        // "尖頭電力" in the definition of "空中線電力" (the scope of the name list is the whole law).
        const varRefs = analysis.variableReferences.filter(v => v.attr.refName === "尖頭電力");
        assert.deepStrictEqual(
            varRefs.map(v => [v.attr.declarationID, v.refSentenceTextRange]),
            [
                [
                    "decl-sentence_3-text_1_5",
                    {
                        start: { sentenceIndex: 2, textOffset: 10 },
                        end: { sentenceIndex: 2, textOffset: 14 },
                    },
                ],
            ],
        );
    });
});

