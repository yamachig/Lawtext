import { assert } from "chai";
import { isReferredByLawKindWord } from "./lawKindWord.ts";
import { lawTypeTextOf } from "./lawNum.ts";

describe("Test lawTypeTextOf", () => {
    it("Success case", () => {
        assert.strictEqual(lawTypeTextOf("昭和二十一年勅令第百十八号"), "勅令");
        assert.strictEqual(lawTypeTextOf("平成十八年法務省令第十三号"), "法務省令");
        assert.strictEqual(lawTypeTextOf("令和四年デジタル庁令・総務省令第一号"), "デジタル庁令・総務省令");
        assert.strictEqual(lawTypeTextOf("昭和二十五年電波監理委員会規則第十四号"), "電波監理委員会規則");
        assert.strictEqual(lawTypeTextOf("昭和三十九年人事院規則一三―三"), "人事院規則");
        assert.strictEqual(lawTypeTextOf("会社計算規則"), null);
    });
});

describe("Test isReferredByLawKindWord", () => {
    it("Success case: by the written name", () => {
        assert.isTrue(isReferredByLawKindWord("法", "出入国管理及び難民認定法", "昭和二十六年政令第三百十九号"));
        assert.isTrue(isReferredByLawKindWord("規則", "恩給給与規則", "大正十二年勅令第三百六十九号"));
    });

    it("Success case: by the LawNum", () => {
        assert.isTrue(isReferredByLawKindWord("令", "会社計算規則", "平成十八年法務省令第十三号"));
        assert.isTrue(isReferredByLawKindWord("法", "", "平成二十四年法律第二十四号"));
        assert.isTrue(isReferredByLawKindWord("省令", "", "昭和三十七年運輸省令第四十三号"));
    });

    it("Success case: the written name indicating the other kind", () => {
        assert.isFalse(isReferredByLawKindWord("法", "廃掃法改正令", "平成九年政令第二百六十九号"));
        assert.isFalse(isReferredByLawKindWord("令", "出入国管理及び難民認定法", "昭和二十六年政令第三百十九号"));
    });

    it("Success case: neither the written name nor the LawNum indicates the kind", () => {
        // 物価統制令 has the effect of an act, which is a known limitation.
        assert.isFalse(isReferredByLawKindWord("法", "物価統制令", "昭和二十一年勅令第百十八号"));
        assert.isFalse(isReferredByLawKindWord("令", "国家公務員災害補償法", "昭和二十六年法律第百九十一号"));
    });
});
