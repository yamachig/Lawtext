/* eslint-disable no-irregular-whitespace */
import { test, expect } from "@playwright/test";

test("test downloading Word file", async ({ page }, testInfo) => {
    await page.goto("/");
    await page.addStyleTag({ content: `
@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@100..900&display=swap');
html,body {
  font-family: "Noto Sans JP", sans-serif;
  font-optical-sizing: auto;
  font-style: normal;
}
` });
    await page.evaluate(() => document.fonts.ready);

    await page.getByText("Lawtextへようこそ！").waitFor({ state: "visible" });
    await testInfo.attach("top", { body: await page.screenshot(), contentType: "image/png" });

    for (const lawId of [
        "405AC0000000088",
        "411AC0000000127",
        "423M60000008024",
    ]) {
        await page.goto(`/#/v1:${lawId}`);
        await page.locator(".law-title").waitFor({ state: "visible" });
        await page.locator(".spinner-border").waitFor({ state: "hidden" });
        await testInfo.attach(`${lawId}-lawView`, { body: await page.screenshot(), contentType: "image/png" });
        if (testInfo.project.name.includes("Mobile")) {
            await page.getByTitle(/^サイドバーの表示を切り替える/).click();
            await page.getByTitle(/^保存設定$/).waitFor({ state: "visible" });
            await testInfo.attach(`${lawId}-sidebar`, { body: await page.screenshot(), contentType: "image/png" });
        }
        await page.getByTitle(/^保存設定$/).click();
        const radio = page.getByRole("radio", { name: /^添付PDFファイルを埋め込み＋画像化してWord出力/ });
        await radio.check();
        await expect(radio).toBeChecked();
        await testInfo.attach(`${lawId}-dropdown`, { body: await page.screenshot(), contentType: "image/png" });
        await page.keyboard.press("Escape");
        await radio.waitFor({ state: "hidden" });
        const downloadPromise = page.waitForEvent("download");
        await page.getByTitle(/^Wordファイルを保存$/).click();
        const download = await downloadPromise;
        await download.saveAs(testInfo.outputPath(download.suggestedFilename()));

        if (testInfo.project.name.includes("Mobile")) {
            await page.mouse.click((page.viewportSize()?.width ?? 300) - 10, 10);
            await page.getByTitle(/^保存設定$/).waitFor({ state: "hidden" });
        }

        await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
    }
});

test("test peekView", async ({ page }, testInfo) => {
    await page.goto("/#/v1:405AC0000000088");
    await page.addStyleTag({ content: `
@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@100..900&display=swap');
html,body {
  font-family: "Noto Sans JP", sans-serif;
  font-optical-sizing: auto;
  font-style: normal;
}
` });
    await page.evaluate(() => document.fonts.ready);

    const a_1 = page.getByText(/^第一条　この法律は、処分、行政指導及び届出に関する手続並びに命令等/);
    await a_1.getByText(/^命令等$/).first().click();
    await expect(a_1).toHaveText(/第二条第八号　命令等　内閣又は行政機関が定める次に掲げるものをいう。/);

    await testInfo.attach("a_1", { body: await page.screenshot(), contentType: "image/png" });

    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");

    const a_2__i_5__si1_1 = page.getByText(/^イ　法律の規定に基づき内閣に置かれる機関若しくは内閣の所轄の下に置かれる機関、宮内庁、内閣府設置法（平成十一年法律第八十九号）第四十九条第一項若しくは第二項/);
    await a_2__i_5__si1_1.getByText(/^第二項$/).first().click();
    await expect(a_2__i_5__si1_1).toHaveText(/第四十九条第二項　法律で国務大臣をもってその長に充てることと定められている前項の委員会には、特に必要がある場合においては、委員会又は庁を置くことができる。/, { timeout: 5000 });

    await testInfo.attach("a_2__i_5__si1_1", { body: await page.screenshot(), contentType: "image/png" });

    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");

    await page.goto("/#/v1:359AC0000000086");

    const a_31__p_4 = page.getByText(/^７　総務大臣は、第一種指定電気通信設備を設置する電気通信事業者が第五項各号に掲げる行為を行つていると認めるとき、又は前項の委託を受けた子会社が前条第四項各号に掲げる行為若しくは第五項各号に掲げる行為を行つていると認めるときは、当該電気通信事業者に対し、同項各号に掲げる行為の停止若しくは変更を命じ、又は当該委託を受けた子会社による同条/);
    await a_31__p_4.getByText(/^同条$/).first().click();
    await expect(a_31__p_4).toHaveText(/第三十条　総務大臣は、総務省令で定めるところにより、/);

    await testInfo.attach("a_31__p_4", { body: await page.screenshot(), contentType: "image/png" });

    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

test("test peekView of an external subitem", async ({ page }, testInfo) => {
    await page.goto("/#/v1:428M60000008031");

    const a_1 = page.getByText(/^第一条　この省令は、第二種指定電気通信設備との接続に関し/);
    await a_1.getByText(/^ロ$/).first().click();
    await expect(a_1).toHaveText(/第三十四条第三項第一号ロ　総務省令で定める機能ごとの第二種指定電気通信設備を設置する電気通信事業者が取得すべき金額/, { timeout: 10000 });
    await expect(a_1).not.toHaveText(/技術的及び経済的に可能な接続箇所/);

    await testInfo.attach("a_1", { body: await page.screenshot(), contentType: "image/png" });

    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

test("test peekView inside a table cell opens across the law body", async ({ page }, testInfo) => {
    await page.goto("/#/v1:428M60000008031/a=16/p=2");

    const row = page.locator("tr").filter({ hasText: /^第五条接続会計規則別表第三自らの接続会計規則/ });
    const cell = row.locator("td").nth(2);
    await cell.getByText(/^接続会計規則$/).first().click();
    await expect(cell).toContainText(/第二条第一項　この省令において使用する用語は、/, { timeout: 10000 });

    await testInfo.attach("table cell", { body: await page.screenshot(), contentType: "image/png" });

    const peek = cell.locator(".lawtext-container-ref-open > div");
    const peekBox = await peek.boundingBox();
    const cellBox = await cell.boundingBox();
    const tableBox = await row.locator("xpath=ancestor::table[1]").boundingBox();
    const viewportWidth = page.viewportSize()?.width ?? 0;
    expect(peekBox && cellBox && tableBox).toBeTruthy();
    if (!peekBox || !cellBox || !tableBox) return;
    expect(peekBox.x).toBeLessThan(cellBox.x);
    expect(peekBox.x).toBeLessThanOrEqual(tableBox.x + 1);
    expect(peekBox.x + peekBox.width).toBeLessThanOrEqual(tableBox.x + tableBox.width + 1);
    expect(peekBox.x + peekBox.width).toBeLessThanOrEqual(viewportWidth);

    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

const getScrollTop = (page: import("@playwright/test").Page) => page.locator(".law-anchor-scroll-box").evaluate(el => el.scrollTop);

const scrollTo = async (page: import("@playwright/test").Page, scrollTop: number) => {
    await page.locator(".law-anchor-scroll-box").evaluate((el, scrollTop) => { el.scrollTop = scrollTop; }, scrollTop);
    await expect.poll(async () => Math.abs(await getScrollTop(page) - scrollTop)).toBeLessThan(2);
};

test("test link in peekView of an internal reference", async ({ page }, testInfo) => {
    await page.goto("/#/v1:359AC0000000086");

    const a_31__p_7 = page.getByText(/^７　総務大臣は、第一種指定電気通信設備を設置する電気通信事業者が第五項各号に掲げる行為を行つていると認めるとき、又は前項の委託を受けた子会社が前条第四項各号に掲げる行為若しくは第五項各号に掲げる行為を行つていると認めるときは、当該電気通信事業者に対し、同項各号に掲げる行為の停止若しくは変更を命じ、又は当該委託を受けた子会社による同条/);
    await a_31__p_7.getByText(/^同条$/).first().click();
    await expect(a_31__p_7).toHaveText(/第三十条　総務大臣は、総務省令で定めるところにより、/);

    const link = a_31__p_7.locator(".lawtext-peek-link");
    await expect(link).toHaveAttribute("href", "#/v1:359AC0000000086/Article=30");
    await expect(link).not.toHaveAttribute("target");
    await expect(link).toHaveAttribute("title", "参照先へ移動");

    const scrollTopBefore = await getScrollTop(page);
    await link.click();
    await expect(page).toHaveURL(/#\/v1:359AC0000000086\/Article=30$/);
    await expect(page.getByText(/^第三十条　総務大臣は、総務省令で定めるところにより、/).first()).toBeInViewport();

    await testInfo.attach("a_30", { body: await page.screenshot(), contentType: "image/png" });

    await expect.poll(async () => Math.abs(await getScrollTop(page) - scrollTopBefore)).toBeGreaterThan(100);

    await page.goBack();
    await expect(page).toHaveURL(/#\/v1:359AC0000000086$/);
    await expect.poll(async () => Math.abs(await getScrollTop(page) - scrollTopBefore)).toBeLessThan(2);
    await expect(a_31__p_7).toBeInViewport();

    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

test("test link in peekView of a variable reference", async ({ page }, testInfo) => {
    await page.goto("/#/v1:405AC0000000088");

    const a_1 = page.getByText(/^第一条　この法律は、処分、行政指導及び届出に関する手続並びに命令等/);
    await a_1.getByText(/^命令等$/).first().click();
    await expect(a_1).toHaveText(/第二条第八号　命令等　内閣又は行政機関が定める次に掲げるものをいう。/);

    const link = a_1.locator(".lawtext-peek-link");
    await expect(link).toHaveAttribute("href", "#/v1:405AC0000000088/Article=2/Item=8");
    await expect(link).not.toHaveAttribute("target");

    await link.click();
    await expect(page).toHaveURL(/#\/v1:405AC0000000088\/Article=2\/Item=8$/);
    await expect(page.getByText(/^八　命令等　内閣又は行政機関が定める次に掲げるものをいう。/)).toBeInViewport();

    await testInfo.attach("a_2__p_1__i_8", { body: await page.screenshot(), contentType: "image/png" });

    await a_1.getByText(/^命令等$/).first().click();
    await expect(a_1.locator(".lawtext-peek-link")).toHaveCount(0);
    await scrollTo(page, 0);
    const a_1__p_2 = page.getByText(/^２　処分、行政指導及び届出に関する手続並びに命令等/);
    await a_1__p_2.getByText(/^命令等$/).first().click();
    const peekLink = a_1__p_2.locator(".lawtext-peek-link");
    await peekLink.waitFor();
    const scrollTopBeforeSecondMove = await getScrollTop(page);
    await peekLink.click();
    await expect(page).toHaveURL(/#\/v1:405AC0000000088\/Article=2\/Item=8$/);
    await expect(page.getByText(/^八　命令等　内閣又は行政機関が定める次に掲げるものをいう。/)).toBeInViewport();
    await expect.poll(async () => Math.abs(await getScrollTop(page) - scrollTopBeforeSecondMove)).toBeGreaterThan(100);

    await page.goBack();
    await expect(page).toHaveURL(/#\/v1:405AC0000000088\/Article=2\/Item=8$/);
    await expect.poll(async () => Math.abs(await getScrollTop(page) - scrollTopBeforeSecondMove)).toBeLessThan(2);

    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

test("test back after moving by the table of contents", async ({ page }, testInfo) => {
    await page.goto("/#/v1:405AC0000000088");
    await page.locator(".law-title").waitFor({ state: "visible" });
    await page.locator(".spinner-border").waitFor({ state: "hidden" });

    await scrollTo(page, 2000);

    if (testInfo.project.name.includes("Mobile")) {
        await page.getByTitle(/^サイドバーの表示を切り替える/).click();
    }
    const tocLink = page.getByRole("link", { name: /^第三十九条（意見公募手続）/ });
    await tocLink.click();
    if (testInfo.project.name.includes("Mobile")) {
        await page.mouse.click((page.viewportSize()?.width ?? 300) - 10, 10);
        await tocLink.waitFor({ state: "hidden" });
    }
    await expect(page).toHaveURL(/#\/v1:405AC0000000088\/a=39$/);
    await expect(page.getByText(/^第三十九条　命令等制定機関は、命令等を定めようとする場合には、/)).toBeInViewport();

    await testInfo.attach("a_39", { body: await page.screenshot(), contentType: "image/png" });

    await page.goBack();
    await expect(page).toHaveURL(/#\/v1:405AC0000000088$/);
    await expect.poll(async () => Math.abs(await getScrollTop(page) - 2000)).toBeLessThan(2);

    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

test("test back after moving to another law by the search", async ({ page }, testInfo) => {
    await page.goto("/#/v1:405AC0000000088");
    await page.locator(".law-title").waitFor({ state: "visible" });
    await page.locator(".spinner-border").waitFor({ state: "hidden" });

    await scrollTo(page, 2000);

    const textbox = page.locator("input[placeholder='法令名か法令番号を検索']").first();
    if (testInfo.project.name.includes("Mobile")) {
        await page.getByTitle(/^サイドバーの表示を切り替える/).click();
        await textbox.waitFor({ state: "visible" });
    }
    await textbox.focus();
    await textbox.fill("国旗国歌法");
    const dropdown = page.locator("ul.dropdown-menu").first();
    await dropdown.getByText("国旗及び国歌に関する法律", { exact: true }).click();
    await expect(page).toHaveURL(/#\/v1:411AC0000000127$/);
    await page.locator(".law-title").getByText("国旗及び国歌に関する法律").waitFor({ state: "visible" });
    if (testInfo.project.name.includes("Mobile")) {
        await page.mouse.click((page.viewportSize()?.width ?? 300) - 10, 10);
        await textbox.waitFor({ state: "hidden" });
    }

    await page.goBack();
    await expect(page).toHaveURL(/#\/v1:405AC0000000088$/);
    await page.locator(".law-title").getByText("行政手続法").waitFor({ state: "visible" });
    await expect.poll(async () => Math.abs(await getScrollTop(page) - 2000)).toBeLessThan(2);

    await testInfo.attach("back", { body: await page.screenshot(), contentType: "image/png" });
    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

test("test link in peekView of an external reference", async ({ page, context }, testInfo) => {
    await page.goto("/#/v1:428M60000008031");

    const a_1 = page.getByText(/^第一条　この省令は、第二種指定電気通信設備との接続に関し/);
    await a_1.getByText(/^ロ$/).first().click();
    await expect(a_1).toHaveText(/第三十四条第三項第一号ロ　総務省令で定める機能ごとの第二種指定電気通信設備を設置する電気通信事業者が取得すべき金額/, { timeout: 10000 });

    const link = a_1.locator(".lawtext-peek-link");
    await expect(link).toHaveAttribute("href", "#/昭和五十九年法律第八十六号/Article=34/Paragraph=3/Item=1/Subitem1=2");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("title", "参照先を新しいタブで開く");

    const [newPage] = await Promise.all([
        context.waitForEvent("page"),
        link.click(),
    ]);
    await expect(newPage.getByText(/^ロ　総務省令で定める機能ごとの第二種指定電気通信設備を設置する電気通信事業者が取得すべき金額/)).toBeInViewport({ timeout: 30000 });

    await testInfo.attach("new page", { body: await newPage.screenshot(), contentType: "image/png" });
    await expect(newPage.locator("body")).not.toContainText("エラーが発生しました：");
    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

test("test navigation", async ({ page }, testInfo) => {
    await page.goto("/");
    await page.addStyleTag({ content: `
@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@100..900&display=swap');
html,body {
  font-family: "Noto Sans JP", sans-serif;
  font-optical-sizing: auto;
  font-style: normal;
}
` });
    await page.evaluate(() => document.fonts.ready);

    await page.getByText("Lawtextへようこそ！").waitFor({ state: "visible" });
    await testInfo.attach("top", { body: await page.screenshot(), contentType: "image/png" });

    for (const [path, lawTitle] of [
        ["/#/v1:405AC0000000088", "行政手続法"],
        ["/#/マイナンバー法", "行政手続における特定の個人を識別するための番号の利用等に関する法律"],
        ["/#/昭和五十九年法律第八十六号", "電気通信事業法"],
    ]) {
        await page.goto(path);
        await page.locator(".law-title").waitFor({ state: "visible" });
        await page.locator(".spinner-border").waitFor({ state: "hidden" });

        await expect(page.locator(".law-title")).toHaveText(lawTitle);
        await testInfo.attach(`${path}-lawView`, { body: await page.screenshot(), contentType: "image/png" });

        await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
    }
});

test("test search", async ({ page }, testInfo) => {
    await page.goto("/");
    await page.addStyleTag({ content: `
@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@100..900&display=swap');
html,body {
  font-family: "Noto Sans JP", sans-serif;
  font-optical-sizing: auto;
  font-style: normal;
}
` });
    await page.evaluate(() => document.fonts.ready);

    await page.getByText("Lawtextへようこそ！").waitFor({ state: "visible" });
    await testInfo.attach("top", { body: await page.screenshot(), contentType: "image/png" });

    const textbox = page.locator("input[placeholder='法令名か法令番号を検索']").first();
    const dropdown = page.locator("ul.dropdown-menu").first();

    for (const [key, lawTitle, lawID] of [
        ["マイナンバー法", "行政手続における特定の個人を識別するための番号の利用等に関する法律", "425AC0000000027"],
        ["行手法", "行政手続法", "405AC0000000088"],
        ["個人情報保護法", "個人情報の保護に関する法律", "415AC0000000057"],
        ["国旗国歌法", "国旗及び国歌に関する法律", "411AC0000000127"],
    ]) {

        if (testInfo.project.name.includes("Mobile")) {
            await page.getByTitle(/^サイドバーの表示を切り替える/).click();
            await textbox.waitFor({ state: "visible" });
            await testInfo.attach(`${key}-sidebar`, { body: await page.screenshot(), contentType: "image/png" });
        }

        await textbox.focus();
        await textbox.fill(key);
        await dropdown.waitFor({ state: "visible" });

        const link = dropdown.getByText(lawTitle, { exact: true });
        await link.waitFor({ state: "visible" });
        await testInfo.attach(`${key}-filled`, { body: await page.screenshot(), contentType: "image/png" });

        await link.click();

        await page.locator(".law-title").waitFor({ state: "visible" });
        await page.locator(".spinner-border").waitFor({ state: "hidden" });

        if (testInfo.project.name.includes("Mobile")) {
            await page.mouse.click((page.viewportSize()?.width ?? 300) - 10, 10);
            await textbox.waitFor({ state: "hidden" });
        }

        await testInfo.attach(`${key}-lawView`, { body: await page.screenshot(), contentType: "image/png" });

        await expect(page).toHaveURL(new RegExp(`.*#/v1:${lawID}$`));

        await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
    }
});

const recordLawDataElms = (page: import("@playwright/test").Page): (string | null)[] => {
    const elms: (string | null)[] = [];
    page.on("request", request => {
        const url = new URL(request.url());
        if (url.host === "laws.e-gov.go.jp" && url.pathname.startsWith("/api/2/law_data/")) elms.push(url.searchParams.get("elm"));
    });
    return elms;
};

test("test peekView of an external appendix item with the Num attribute", async ({ page }, testInfo) => {
    await page.goto("/#/v1:409CO0000000346");
    await page.locator(".law-title").waitFor({ state: "visible" });
    await page.locator(".spinner-border").waitFor({ state: "hidden" });
    const elms = recordLawDataElms(page);

    const cell = page.getByText(/^ト　森林法（昭和二十六年法律第二百四十九号）第百九十三条に規定する林道の開設又は拡張の事業であって、森林法施行令（昭和二十六年政令第二百七十六号）別表第三/);
    await cell.getByText(/^別表第三$/).first().click();
    await expect(cell).toHaveText(/別表第三（第十二条関係）/, { timeout: 10000 });
    expect(elms).toEqual(["AppdxTable_3"]);

    await testInfo.attach("cell", { body: await page.screenshot(), contentType: "image/png" });
    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

test("test peekView of an external appendix item by the order of appearance", async ({ page }, testInfo) => {
    await page.goto("/#/v1:420M60000200024");
    await page.locator(".law-title").waitFor({ state: "visible" });
    await page.locator(".spinner-border").waitFor({ state: "hidden" });
    const elms = recordLawDataElms(page);

    const a_1 = page.getByText(/^第一条　環境影響評価法施行令（平成九年政令第三百四十六号。以下「令」という。）別表第一/);
    await a_1.getByText(/^別表第一$/).first().click();
    await expect(a_1).toHaveText(/別表第一（第一条、第三条、第七条関係）/, { timeout: 10000 });
    expect(elms).toEqual(["AppdxTable_1", "AppdxTable[1]"]);

    await testInfo.attach("a_1", { body: await page.screenshot(), contentType: "image/png" });
    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

test("test peekView of an external appendix item found by the title in the whole law", async ({ page }, testInfo) => {
    await page.goto("/#/v1:346CO0000000264");
    await page.locator(".law-title").waitFor({ state: "visible" });
    await page.locator(".spinner-border").waitFor({ state: "hidden" });
    const elms = recordLawDataElms(page);

    const a_5 = page.getByText(/^第五条　法第二条第五号の政令で定める施設は、大気汚染防止法施行令別表第二/);
    await a_5.getByText(/^別表第二$/).first().click();
    await expect(a_5).toHaveText(/別表第二（第三条関係）/, { timeout: 20000 });
    await expect(a_5).not.toHaveText(/別表第一の二/);
    expect(elms).toEqual(["AppdxTable_2", "AppdxTable[2]", null]);

    await testInfo.attach("a_5", { body: await page.screenshot(), contentType: "image/png" });
    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

test("test peekView of an external appendix item consisting of multiple elements", async ({ page }, testInfo) => {
    test.slow();
    await page.goto("/#/v1:347M50002000032/a=100");
    await page.locator(".law-title").waitFor({ state: "visible" });
    await page.locator(".spinner-border").waitFor({ state: "hidden" });

    const a_100 = page.getByText(/^第百条　法に基づく省令に定める様式（様式第十一号、様式第十二号、様式第二十一号の二の二、様式第二十一号の七、鉛則様式第三号/);
    await a_100.getByText(/^様式第三号$/).first().click();
    await expect(a_100).toHaveText(/様式第３号（第５５条関係）（表面）.*様式第３号（第５５条関係）（裏面）/, { timeout: 20000 });

    await testInfo.attach("a_100", { body: await page.screenshot(), contentType: "image/png" });
    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

test("test peekView of an item inside an external appendix item", async ({ page }, testInfo) => {
    await page.goto("/#/v1:346CO0000000264/a=5_3");
    await page.locator(".law-title").waitFor({ state: "visible" });
    await page.locator(".spinner-border").waitFor({ state: "hidden" });
    const elms = recordLawDataElms(page);

    const a_5_3 = page.getByText(/^第五条の三　法第二条第七号の政令で定める施設は、ダイオキシン類対策特別措置法施行令（平成十一年政令第四百三十三号）別表第一第一号/);
    await a_5_3.getByText(/^第一号$/).first().click();
    await expect(a_5_3).toHaveText(/別表第一第一号\s*焼結鉱/, { timeout: 10000 });
    expect(elms).toEqual(["AppdxTable_1-AppdxTableTitle", "AppdxTable[1]-AppdxTableTitle", "AppdxTable[1]-Item_1"]);

    await testInfo.attach("a_5_3", { body: await page.screenshot(), contentType: "image/png" });
    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

test("test peekView of an item inside an external appendix item whose Num attribute differs from the title", async ({ page }, testInfo) => {
    await page.goto("/#/v1:346CO0000000264/a=3");
    await page.locator(".law-title").waitFor({ state: "visible" });
    await page.locator(".spinner-border").waitFor({ state: "hidden" });
    const elms = recordLawDataElms(page);

    const a_3 = page.getByText(/^第三条　法第二条第二号の政令で定める施設は、水質汚濁防止法施行令（昭和四十六年政令第百八十八号）別表第一第二号/);
    await a_3.getByText(/^第二号$/).nth(1).click();
    await expect(a_3).toHaveText(/別表第一第二号\s*畜産食料品製造業/, { timeout: 10000 });
    await expect(a_3).not.toHaveText(/豚房施設/);
    expect(elms).toEqual(["AppdxTable_1-AppdxTableTitle", "AppdxTable[1]-AppdxTableTitle", "AppdxTable[1]-Item_2", "AppdxTable[1]"]);

    await testInfo.attach("a_3", { body: await page.screenshot(), contentType: "image/png" });
    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

test("test peekView of an item inside an external appendix item found by the title in the whole law", async ({ page }, testInfo) => {
    test.slow();
    await page.goto("/#/v1:347M50002000032/a=560");
    await page.locator(".law-title").waitFor({ state: "visible" });
    await page.locator(".spinner-border").waitFor({ state: "hidden" });
    const elms = recordLawDataElms(page);

    const a_560 = page.getByText(/^第五百六十条　事業者は、鋼管足場に使用する鋼管のうち、令別表第八第一号/);
    await a_560.getByText(/^第一号$/).first().click();
    await expect(a_560).toHaveText(/別表第八第一号\s*わく組足場用の部材/, { timeout: 20000 });
    expect(elms).toEqual(["AppdxTable_8-AppdxTableTitle", "AppdxTable[8]-AppdxTableTitle", null]);

    await testInfo.attach("a_560", { body: await page.screenshot(), contentType: "image/png" });
    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

test("test placeholders of attached files do not overflow the law body on a narrow screen", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 393, height: 851 });
    await page.route("https://laws.e-gov.go.jp/api/2/attachment/**", () => { /* keep the placeholders loading */ });

    await page.goto("/#/v1:325M50080000014");
    await page.locator(".law-title").waitFor({ state: "visible" });
    await page.locator(".spinner-border").waitFor({ state: "hidden" });

    const placeholder = page.getByText("[./pict/2JH00000018219.jpg]");
    await placeholder.scrollIntoViewIfNeeded();
    await expect(placeholder.locator(".fig-loading")).toHaveText("読み込み中...");
    await testInfo.attach("loading-placeholder", { body: await page.screenshot(), contentType: "image/png" });

    const [scrollWidth, clientWidth] = await page.locator(".law-anchor-scroll-box").evaluate(el => [el.scrollWidth, el.clientWidth]);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);

    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});

test("test lazy loading of attached files", async ({ page }, testInfo) => {
    const apiRequests: URL[] = [];
    page.on("request", request => {
        const url = new URL(request.url());
        if (url.host === "laws.e-gov.go.jp") apiRequests.push(url);
    });
    const attachmentRequests = () => apiRequests.filter(url => url.pathname.startsWith("/api/2/attachment/"));

    let releaseAttachments = () => { /* */ };
    const attachmentsReleased = new Promise<void>(resolve => { releaseAttachments = resolve; });
    await page.route("https://laws.e-gov.go.jp/api/2/attachment/**", async route => {
        await attachmentsReleased;
        await route.continue();
    });

    await page.goto("/#/v1:411AC0000000127");
    await page.locator(".law-title").waitFor({ state: "visible" });
    await page.locator(".spinner-border").waitFor({ state: "hidden" });

    const lawDataRequests = apiRequests.filter(url => url.pathname.startsWith("/api/2/law_data/"));
    expect(lawDataRequests.length).toBeGreaterThan(0);
    for (const url of lawDataRequests) {
        expect(url.searchParams.get("include_attached_file_content")).not.toBe("true");
    }

    const placeholder1 = page.getByText("[./pict/H11HO127-001.jpg]");
    await placeholder1.scrollIntoViewIfNeeded();
    await expect(placeholder1.locator(".fig-loading")).toHaveText("読み込み中...");
    await testInfo.attach("loading-placeholder", { body: await page.screenshot(), contentType: "image/png" });

    releaseAttachments();
    const img1 = page.locator("img.fig-img[src^='data:image/jpeg']").first();
    await img1.waitFor({ state: "visible" });
    expect(attachmentRequests().map(url => url.searchParams.get("src"))).toContain("./pict/H11HO127-001.jpg");
    await testInfo.attach("attached-image", { body: await page.screenshot(), contentType: "image/png" });

    await expect(page.locator("body")).not.toContainText("エラーが発生しました：");
});
